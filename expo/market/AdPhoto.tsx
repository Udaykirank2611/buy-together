import { Image } from "expo-image";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as Picker from "expo-image-picker";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Keyboard, Platform, Pressable, StyleSheet, View } from "react-native";
import { supabase } from "@/integrations/supabase/client";
import { apiFetch, isBackendAvailable } from "@/lib/lovable-api";
import type { AdKind } from "./adPayload";
import { colors, Icon, Text } from "./ui";
import { PhotoButton } from "./PhotoViewer";

const prefix = "/api/public/media/listing-images/";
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
    return { base64: asset.base64, contentType: asset.mimeType, uri: asset.uri };
  }

  // Convert phone formats such as HEIC and avoid sending camera location metadata.
  const context = ImageManipulator.manipulate(asset.uri);
  try {
    if (Math.max(asset.width, asset.height) > 2200) {
      context.resize(asset.width > asset.height ? { width: 2200 } : { height: 2200 });
    }
    const image = await context.renderAsync();
    try {
      const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
      if (!result.base64) throw new Error("Couldn’t read this photo. Try another one.");
      return { base64: result.base64, contentType: "image/jpeg", uri: result.uri };
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

export function useAdPhoto(kind: AdKind, userId: string, image: string, change: (image: string) => void) {
  const [preview, setPreview] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const selecting = useRef(false);

  useEffect(() => {
    if (!image || preview || !image.startsWith(prefix + userId + "/")) return;
    let active = true;
    // Never put a signed URL or raw image data in a saved draft.
    if (kind === "offer") {
      void photoRequest(userId, undefined, image.slice(prefix.length)).then(result => {
        if (active && typeof result.url === "string") setPreview(result.url);
      }).catch(() => {});
    } else {
      const base = process.env.EXPO_PUBLIC_LOVABLE_API_URL?.replace(/\/+$/, "");
      if (base) setPreview(base + image);
    }
    return () => { active = false; };
  }, [image, kind, preview, userId]);

  useEffect(() => () => {
    if (Platform.OS === "web" && preview.startsWith("blob:")) URL.revokeObjectURL(preview);
  }, [preview]);

  async function select() {
    if (selecting.current) return;
    Keyboard.dismiss();
    selecting.current = true;
    try {
      const result = await Picker.launchImageLibraryAsync({
        mediaTypes: ["images"], allowsMultipleSelection: false, quality: 1, base64: Platform.OS === "web",
      });
      if (result.canceled) return;
      setUploading(true);
      setError("");
      const { base64, contentType, uri } = await prepare(result.assets[0]);
      if (base64.length > Math.ceil(maxBytes / 3) * 4) throw new Error("Choose a photo up to 5 MB.");
      const { path } = await photoRequest(userId, {
        base64, contentType, purpose: kind === "offer" ? "split-offer" : "standard",
      });
      if (typeof path !== "string" || !path.startsWith(userId + "/")) throw new Error("Upload incomplete. Please choose the photo again.");
      setPreview(uri);
      change(prefix + path);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "";
      setError(message && !/network request failed|failed to fetch|aborted|^call to/i.test(message)
        ? message : "Couldn’t upload your photo. Check your connection and try again.");
    } finally {
      selecting.current = false;
      setUploading(false);
    }
  }

  function remove() {
    setPreview("");
    setError("");
    change("");
  }

  const button = image ? "Replace photo" : "Upload product image";
  const picker = (
    <View style={s.container}>
      <Text weight="bold" style={s.label}>Product image (optional)</Text>
      <View style={[s.box, !!image && s.filled]}>
        {!!image && (preview ? (
          <PhotoButton source={preview} title="Product image" label="View product image" privatePhoto style={s.image} badge="corner">
            <Image source={{ uri: preview }} contentFit="contain" cachePolicy="none" style={StyleSheet.absoluteFill}
              accessibilityLabel="Product image preview" />
          </PhotoButton>
        ) : <Text weight="medium" style={s.hint}>Photo attached to draft</Text>)}
        <View style={s.actions}>
          <Pressable accessibilityRole="button" accessibilityLabel={button} disabled={uploading} onPress={select} style={s.action}>
            {uploading ? <ActivityIndicator color={colors.blue} /> : <Icon name="add_photo_alternate" color={colors.blue} size={22} />}
            <Text weight="bold" style={s.primary}>{uploading ? "Processing image…" : button}</Text>
          </Pressable>
          {!!image && <Pressable accessibilityRole="button" accessibilityLabel="Remove photo"
            disabled={uploading} onPress={remove} style={s.delete}><Icon name="delete" color={colors.red} size={20} /></Pressable>}
        </View>
        {!image && <Text style={s.hint}>JPEG, PNG or WebP · Up to 5 MB</Text>}
      </View>
      {!!error && <>
        <Text accessibilityRole="alert" style={s.error}>{error}</Text>
        <Pressable accessibilityRole="button" onPress={() => setError("")} style={s.resolve}>
          <Text weight="bold" style={s.primary}>{image ? "Keep previous photo" : "Continue without a photo"}</Text>
        </Pressable>
      </>}
    </View>
  );
  return { picker, uploading, error };
}

const s = StyleSheet.create({
  container: { gap: 7 },
  label: { fontSize: 14 },
  box: { borderWidth: 1, borderStyle: "dashed", borderColor: "#9EB9F8", backgroundColor: "#F6F9FF",
    borderRadius: 16, padding: 10, alignItems: "center", gap: 2, paddingBottom: 14 },
  filled: { borderStyle: "solid", borderColor: colors.line, paddingBottom: 4 },
  image: { height: 175, width: "100%", borderRadius: 12, overflow: "hidden" },
  actions: { flexDirection: "row", alignItems: "center", gap: 10 },
  action: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 44, flexShrink: 1 },
  primary: { color: colors.blue, fontSize: 14, flexShrink: 1 },
  delete: { minHeight: 44, width: 44, alignItems: "center", justifyContent: "center" },
  hint: { fontSize: 13, color: colors.muted },
  resolve: { minHeight: 38, justifyContent: "center" },
  error: { fontSize: 13, color: colors.red },
});
