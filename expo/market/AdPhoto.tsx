import { Image } from "expo-image";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as Picker from "expo-image-picker";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Keyboard, Platform, Pressable, StyleSheet, View } from "react-native";
import { supabase } from "@/integrations/supabase/client";
import { apiFetch, isBackendAvailable } from "@/lib/lovable-api";
import { photoFields, photoPaths, uploadedImage, type AdKind, type DraftPhotos } from "./adPayload";
import { isVehiclePhoto, maxPhotos, photoPrefix, vehicleCover } from "./gallery";
import { colors, Icon, Text } from "./ui";
import { PhotoButton } from "./PhotoViewer";

const endpoint = "/api/public/listing-photo";
const maxBytes = 5 * 1024 * 1024;

async function photoRequest(userId: string, payload?: object, path?: string) {
  if (!isBackendAvailable()) throw new Error("Photo upload needs a connected app preview. You can save a draft or continue without a photo.");
  const { data } = await supabase.auth.getSession();
  if (data.session?.user.id !== userId) throw new Error("Sign in again to upload your photo.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const response = await apiFetch(endpoint + (path ? "?path=" + encodeURIComponent(path) : ""), {
      method: payload ? "POST" : "GET",
      headers: { Authorization: "Bearer " + data.session.access_token, "Content-Type": "application/json" },
      body: payload && JSON.stringify(payload),
      signal: controller.signal,
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) {
      throw new Error(typeof result?.error === "string" ? result.error : "Couldn’t upload the photo. Try again.");
    }
    return result;
  } finally {
    clearTimeout(timer);
  }
}

async function prepare(asset: Picker.ImagePickerAsset) {
  if (Platform.OS === "web") {
    if (!asset.base64 || !["image/jpeg", "image/png", "image/webp"].includes(asset.mimeType || "")) {
      throw new Error("Choose a JPEG, PNG or WebP image.");
    }
    if ((asset.fileSize ?? 0) > maxBytes) throw new Error("Choose a photo up to 5 MB.");
    const original = { base64: asset.base64, contentType: asset.mimeType, uri: asset.uri };
    // Preserve animated and transparent web uploads. Keep the existing blob
    // for preview so the picker still owns exactly one URL per selection.
    if (asset.mimeType !== "image/jpeg" || asset.base64.length < 128 * 1024) return original;
    try {
      const prepared = await encodePhoto(asset);
      release(prepared.uri);
      return prepared.base64.length < original.base64.length ? { ...prepared, uri: asset.uri } : original;
    } catch {
      return original;
    }
  }
  return encodePhoto(asset);
}

async function encodePhoto(asset: Picker.ImagePickerAsset) {
  // Convert phone formats such as HEIC and avoid sending camera location metadata.
  const context = ImageManipulator.manipulate(asset.uri);
  try {
    if (Math.max(asset.width, asset.height) > 1920) {
      context.resize(asset.width > asset.height ? { width: 1920 } : { height: 1920 });
    }
    const image = await context.renderAsync();
    try {
      const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.84, base64: true });
      if (!result.base64) throw new Error("Couldn’t read this photo. Try another one.");
      return { base64: result.base64, contentType: "image/jpeg", uri: result.uri };
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

function release(uri: string) {
  if (Platform.OS === "web" && uri.startsWith("blob:")) URL.revokeObjectURL(uri);
}

function Preview({ kind, userId, image, local, index, single }: {
  kind: AdKind; userId: string; image: string; local?: string; index: number; single: boolean;
}) {
  const [remote, setRemote] = useState("");
  const [failed, setFailed] = useState(false);
  const src = local || (isVehiclePhoto(image, userId) ? image : remote);
  useEffect(() => {
    if (local || isVehiclePhoto(image, userId)) return;
    let active = true;
    // Only the current owner can retrieve a short-lived preview of an unpublished split offer.
    if (kind === "offer") {
      void photoRequest(userId, undefined, image.slice(photoPrefix.length)).then(result => {
        if (active && typeof result.url === "string") setRemote(result.url);
      }).catch(() => {});
    } else {
      const base = process.env.EXPO_PUBLIC_LOVABLE_API_URL?.replace(/\/+$/, "");
      if (base) setRemote(base + image);
    }
    return () => { active = false; };
  }, [image, kind, local, userId]);

  if (!src || failed) return <View style={s.placeholder}>
    <Icon name="image" color={colors.muted} />
    <Text style={s.hint}>Photo {index + 1} attached</Text>
  </View>;
  const title = single ? "Product image" : "Product image " + (index + 1);
  return <PhotoButton source={src} title={title} label={"View " + title.toLowerCase()} privatePhoto
    style={StyleSheet.absoluteFill} badge="corner">
    <Image source={{ uri: src }} contentFit={single ? "contain" : "cover"} cachePolicy="none"
      onError={() => setFailed(true)} style={StyleSheet.absoluteFill} accessibilityLabel={title + " preview"} />
  </PhotoButton>;
}

async function uploadVehicle(base64: string, userId: string) {
  const { data, error } = await supabase.functions.invoke("vehicle-photo", { body: { base64 } });
  if (error || !data?.url || !isVehiclePhoto(data.url, userId)) {
    throw new Error("Couldn’t upload the vehicle photo. Check your administrator access and try again.");
  }
  return data.url as string;
}

export function useAdPhoto(kind: AdKind, userId: string, draft: DraftPhotos,
  change: (photos: DraftPhotos) => void, submitting: boolean, vehicle = false) {
  const images = draft.image ? [draft.image, ...draft.extraImages] : [];
  const remaining = maxPhotos - images.length;
  const purpose = kind === "offer" ? "split-offer" : "standard";
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const uploading = !!progress;
  const disabled = submitting || uploading;
  const selecting = useRef(false);
  const mounted = useRef(true);
  const blobs = useRef(new Set<string>());
  const gallery = useRef<{ key: string; image: string } | null>(null);

  useEffect(() => {
    mounted.current = true;
    const owned = blobs.current;
    return () => {
      mounted.current = false;
      owned.forEach(release);
      owned.clear();
    };
  }, []);

  async function select() {
    if (disabled || selecting.current || !remaining) return;
    Keyboard.dismiss();
    selecting.current = true;
    let assets: Picker.ImagePickerAsset[] = [];
    let attached = false;
    try {
      const result = await Picker.launchImageLibraryAsync({
        mediaTypes: ["images"], allowsMultipleSelection: remaining > 1, selectionLimit: remaining,
        orderedSelection: true, quality: 1, base64: Platform.OS === "web",
      });
      if (result.canceled) return;
      assets = result.assets;
      if (!mounted.current || !assets.length) return;
      // Some pickers, including browsers, don't enforce selectionLimit.
      if (assets.length > remaining) throw new Error("You can add " + remaining + " more " + (remaining === 1 ? "photo." : "photos."));
      setError("");
      const additions: Record<string, string> = {};
      // Prepare and upload one at a time to keep native image memory bounded.
      for (const [i, asset] of assets.entries()) {
        if (!mounted.current) return;
        setProgress("Uploading " + (i + 1) + " of " + assets.length + "…");
        const { base64, contentType, uri } = await prepare(asset);
        if (base64.length > Math.ceil(maxBytes / 3) * 4) throw new Error("Choose a photo up to 5 MB.");
        const image = vehicle ? await uploadVehicle(base64, userId) :
          uploadedImage((await photoRequest(userId, { base64, contentType, purpose })).path, userId);
        if (images.includes(image) || additions[image]) throw new Error("Choose different photos for this ad.");
        additions[image] = uri;
      }
      if (!mounted.current) return;
      // Commit this selection only once every upload succeeds. Never save local URLs in drafts.
      const next = photoFields([...images, ...Object.keys(additions)]);
      photoPaths(next, userId, vehicle);
      Object.values(additions).forEach(uri => blobs.current.add(uri));
      setPreviews(current => ({ ...current, ...additions }));
      change(next);
      attached = true;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "";
      const reason = message && !/network request failed|failed to fetch|aborted|^call to/i.test(message)
        ? message : "Couldn’t upload. Check your connection and try again.";
      setError((assets.length > 1 ? "No new photos added. " : "") + reason);
    } finally {
      if (!attached) assets.forEach(asset => release(asset.uri));
      selecting.current = false;
      setProgress("");
    }
  }

  function remove(image: string) {
    if (previews[image]) {
      release(previews[image]);
      blobs.current.delete(previews[image]);
      setPreviews(current => {
        const next = { ...current };
        delete next[image];
        return next;
      });
    }
    change(photoFields(images.filter(path => path !== image)));
  }

  async function coverForSubmission() {
    const paths = photoPaths(draft, userId, vehicle);
    if (vehicle && isVehiclePhoto(draft.image, userId)) return vehicleCover(paths);
    if (paths.length < 2) return draft.image;
    const key = JSON.stringify({ purpose, paths });
    if (gallery.current?.key === key) return gallery.current.image;
    try {
      const { path } = await photoRequest(userId, { purpose, paths });
      const image = uploadedImage(path, userId, paths.length);
      // Retry a failed listing write without copying the same gallery again.
      gallery.current = { key, image };
      return image;
    } catch {
      throw new Error("Couldn’t save these photos together. Your ad hasn’t been posted. Try again or edit the photos.");
    }
  }

  const button = images.length ? "Add photos" : "Upload product image";
  const picker = (
    <View style={s.container}>
      <View style={s.heading}>
        <Text weight="bold" style={s.label}>Product photos (optional)</Text>
        <Text weight="bold" style={s.count}>{images.length}/{maxPhotos}</Text>
      </View>
      {images.length > 0 && <View style={s.grid}>
        {images.map((image, index) => {
          const single = images.length === 1;
          return <View key={image} style={[s.tile, single && s.single]}>
            <View style={[s.image, single && s.large]}>
              <Preview {...{ userId, kind, image, index, single }} local={previews[image]} />
              <Pressable accessibilityRole="button" accessibilityLabel={single ? "Remove photo" : "Remove photo " + (index + 1)}
                disabled={disabled} onPress={() => remove(image)} hitSlop={4} style={s.remove}>
                <Icon name="close" color={colors.white} size={19} />
              </Pressable>
            </View>
            {index === 0 ? (
              <View style={[s.caption, s.cover]}>
                <Icon name="star" filled size={17} color={colors.blue} />
                <Text weight="bold" style={s.primary}>Cover</Text>
              </View>
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel={"Make photo " + (index + 1) + " the cover"}
                disabled={disabled} onPress={() => change(photoFields([image, ...images.filter(path => path !== image)]))}
                style={s.caption}>
                <Text weight="bold" style={s.primary}>Set as cover</Text>
              </Pressable>
            )}
          </View>;
        })}
      </View>}
      {remaining > 0 && <Pressable accessibilityRole="button" accessibilityLabel={button} disabled={disabled}
        onPress={select} style={s.box}>
        <View style={s.action}>
          {uploading ? <ActivityIndicator color={colors.blue} /> : <Icon name="add_photo_alternate" color={colors.blue} size={22} />}
          <Text weight="bold" accessibilityLiveRegion="polite" style={s.primary}>{progress || button}</Text>
        </View>
        {!images.length && <Text style={s.hint}>Up to {maxPhotos} photos · 5 MB each</Text>}
      </Pressable>}
      {!!error && <>
        <Text accessibilityRole="alert" style={s.error}>{error}</Text>
        <Pressable accessibilityRole="button" onPress={() => { setError(""); change(photoFields(images)); }} style={s.resolve}>
          <Text weight="bold" style={s.primary}>{images.length ? "Keep attached photos" : "Continue without a photo"}</Text>
        </Pressable>
      </>}
    </View>
  );
  return { picker, uploading, error, coverForSubmission };
}

const s = StyleSheet.create({
  container: { gap: 10 },
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  label: { fontSize: 14, flexShrink: 1 },
  count: { fontSize: 13, color: colors.muted },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 },
  tile: { width: "48.5%", overflow: "hidden", borderRadius: 16, borderWidth: 1, borderColor: colors.line },
  single: { width: "100%" },
  image: { height: 128, width: "100%", backgroundColor: colors.bg },
  large: { height: 174 },
  placeholder: { flex: 1, gap: 4, justifyContent: "center", alignItems: "center", paddingHorizontal: 10 },
  remove: { position: "absolute", top: 6, right: 6, width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "#0D1E34C9" },
  caption: { flexDirection: "row", gap: 5, minHeight: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  cover: { backgroundColor: colors.soft },
  box: { borderWidth: 1, borderStyle: "dashed", borderColor: "#9EB9F8", backgroundColor: "#F6F9FF", borderRadius: 16, padding: 12, alignItems: "center", gap: 6 },
  action: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 24 },
  primary: { color: colors.blue, fontSize: 14, flexShrink: 1, textAlign: "center" },
  hint: { fontSize: 13, color: colors.muted, textAlign: "center" },
  resolve: { minHeight: 40, justifyContent: "center" },
  error: { fontSize: 13, color: colors.red },
});
