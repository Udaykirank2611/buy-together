import { Image } from "expo-image";
import * as Location from "expo-location";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View,
  useWindowDimensions } from "react-native";
import {
  GestureDetector, GestureHandlerRootView, useCompetingGestures, usePanGesture, usePinchGesture, useTapGesture,
} from "react-native-gesture-handler";
import { SafeAreaView } from "react-native-safe-area-context";
import { deviceLocation, withTimeout } from "./deviceLocation";
import type { Point } from "./geo";
import { offsetPoint, tileSize, visibleTiles, type Viewport } from "./mapTiles";
import { reversePlace, type PinPlace, type Place } from "./places";
import { PlaceSuggestions } from "./PlaceSuggestions";
import { colors, Icon, Text } from "./ui";

const tileBase = "https://tile.openstreetmap.org/";
const headers = Platform.OS === "web" ? undefined : { "User-Agent": "Dealationship/1.0 (+https://buytogetherr.lovable.app)" };
const minZoom = 4, maxZoom = 19;

const Tile = memo(function Tile({ path, left, top, report }: {
  path: string; left: number; top: number; report: (path: string, loaded: boolean) => void;
}) {
  const source = useMemo(() => ({ uri: tileBase + path, headers }), [path]);
  return <Image source={source} cachePolicy="memory-disk" style={{ position: "absolute", top, left, height: tileSize, width: tileSize }}
    onLoad={() => report(path, true)} onError={() => report(path, false)} />;
});

type MapProps = {
  initial: Viewport;
  city: string;
  showShops: boolean;
  cancel: () => void;
  confirm: (point: Point, place: Place | null) => void;
};

async function phoneAddress({ lat, lng }: Point) {
  if (Platform.OS === "android" && !(await Location.getForegroundPermissionsAsync()).granted) return;
  const rows = await withTimeout(Location.reverseGeocodeAsync({ latitude: lat, longitude: lng }), 1800);
  return rows?.[0];
}

export function PinMap({ initial, city, showShops, cancel, confirm }: MapProps) {
  const compact = useWindowDimensions().height < 660;
  const [view, setView] = useState(initial);
  const [query, setQuery] = useState("");
  const term = query.trim();
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState("");
  const [bounds, setBounds] = useState({ width: 0, height: 0 });
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const [scale, setScale] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<Record<string, boolean>>({});
  const [lookup, setLookup] = useState<{ point: Point; place: PinPlace | null }>();
  const { centre, zoom } = view;
  const { width, height } = bounds;
  const tiles = width && height ? visibleTiles(drag ? { zoom, centre: offsetPoint(view, -drag.x, -drag.y) } : view, width, height) : [];
  const loaded = status[tiles.find(tile => tile.centre)?.path ?? ""];
  const busy = !!drag || scale !== 1;
  const place = lookup?.point === centre ? lookup.place : null;
  const resolving = lookup?.point !== centre;
  const canResolve = resolving && !busy && !locating && zoom >= 12;
  const report = useCallback((path: string, ok: boolean) => {
    setStatus(previous => previous[path] === ok ? previous : { ...previous, [path]: ok });
  }, []);

  useEffect(() => {
    if (!canResolve) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const native = Platform.OS === "web" ? undefined : () => phoneAddress(centre);
      const result = await reversePlace(centre, controller.signal, native).catch(() => null);
      if (!controller.signal.aborted) setLookup({ point: centre, place: result });
    }, 450);
    const timeout = setTimeout(() => {
      controller.abort();
      setLookup(previous => previous?.point === centre ? previous : { point: centre, place: null });
    }, 6500);
    return () => { clearTimeout(timer); clearTimeout(timeout); controller.abort(); };
  }, [centre, canResolve]);

  function zoomBy(amount: number) {
    setView(previous => ({ ...previous, zoom: Math.max(minZoom, Math.min(maxZoom, previous.zoom + amount)) }));
  }

  function choose(place: Place) {
    Keyboard.dismiss();
    setQuery("");
    setNotice("");
    setView({ centre: place.point, zoom: 17 });
    setLookup({ point: place.point, place });
  }

  async function centreOnPhone() {
    setLocating(true);
    setNotice("");
    const result = await deviceLocation(Location, Platform.OS, true).catch(() => "unavailable" as const);
    setLocating(false);
    if (typeof result === "string") {
      setNotice(result === "blocked" || result === "denied"
        ? "Allow location in settings or move the map to choose your spot."
        : "Couldn’t get your position. Move the map or try again.");
      return;
    }
    // A manual pan while the phone is locating takes priority over the delayed fix.
    setView(previous => previous.centre === centre ? { centre: result.position, zoom: 17 } : previous);
    if (result.approximate) setNotice("Approximate position. Adjust the pin before confirming.");
  }

  const pan = usePanGesture({
    runOnJS: true, minDistance: 4, maxPointers: 1,
    onUpdate: event => setDrag({ x: event.translationX, y: event.translationY }),
    onDeactivate: event => {
      if (!event.canceled) setView({ zoom, centre: offsetPoint(view, -event.translationX, -event.translationY) });
      setDrag(null);
    },
  });
  const tap = useTapGesture({
    runOnJS: true, maxDistance: 6,
    onActivate: event => setView({ zoom, centre: offsetPoint(view, event.x - width / 2, event.y - height / 2) }),
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    onUpdate: event => setScale(Math.min(4, Math.max(0.25, event.scale))),
    onDeactivate: event => {
      if (!event.canceled && event.scale > 0) zoomBy(Math.round(Math.log2(event.scale)));
      setScale(1);
    },
  });
  const gestures = useCompetingGestures(pinch, pan, tap);
  const ready = loaded && !busy && !locating && zoom >= 12 && !resolving;
  const coordinates = centre.lat.toFixed(5) + ", " + centre.lng.toFixed(5);
  const title = busy ? "Adjust your pin" : locating ? "Finding your location…" : zoom < 12 ? "Zoom in to place your pin"
    : resolving ? "Finding this address…" : place?.description || "Address unavailable";
  const preview = () => void Linking.openURL("https://www.google.com/maps/search/?api=1&query="
    + encodeURIComponent(centre.lat + "," + centre.lng)).catch(() => setNotice("Couldn’t open Google Maps."));
  return (
    <Modal visible animationType="slide" onRequestClose={cancel}>
      <GestureHandlerRootView style={s.root}>
        <SafeAreaView style={s.root}>
          <View style={s.header}>
            <Pressable accessibilityLabel="Cancel pin" accessibilityRole="button" onPress={cancel} style={s.control}>
              <Icon name="arrow_back" />
            </Pressable>
            <Text weight="heading" style={s.title}>Drop a pin</Text>
            <Pressable accessibilityRole="link" accessibilityLabel="View pin in Google Maps"
              onPress={preview} style={s.preview}>
              <Text maxFontSizeMultiplier={1.15} weight="bold" style={s.link}>Google Maps</Text>
              <Icon name="open_in_new" size={16} color={colors.blue} />
            </Pressable>
          </View>
          <View style={s.search}>
            <Icon name="search" color={colors.muted} size={21} />
            <TextInput accessibilityLabel="Search the map" placeholder="Search shops or landmarks"
              placeholderTextColor={colors.muted} value={query} style={s.input} autoCorrect={false}
              onChangeText={setQuery} returnKeyType="search" maxLength={100} onSubmitEditing={Keyboard.dismiss} />
            {!!query && <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8}
              onPress={() => { Keyboard.dismiss(); setQuery(""); }}><Icon name="cancel" color={colors.muted} size={20} /></Pressable>}
          </View>
          <View style={s.root}>
          <View style={s.map} onTouchStart={() => { setNotice(""); Keyboard.dismiss(); }}
            onLayout={({ nativeEvent: { layout } }) => setBounds({ width: layout.width, height: layout.height })}>
            <GestureDetector gesture={gestures}>
              <View accessibilityLabel="Location map" style={StyleSheet.absoluteFill} collapsable={false}>
                <View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ scale }] }]}>
                  {tiles.map(tile => <Tile key={attempt + ":" + tile.path} {...tile} report={report} />)}
                </View>
              </View>
            </GestureDetector>
            {!compact && <View pointerEvents="none" style={s.tip}>
              <Text weight="bold" style={s.hint}>Drag the map or tap a spot</Text>
            </View>}
            <View pointerEvents="none" style={s.halo} />
            <View pointerEvents="none" style={s.dot} />
            <View pointerEvents="none" style={[s.pin, busy && { marginTop: -55 }]}>
              <Icon name="location_on" filled color="#DD3648" size={48} />
              <View style={s.eye} />
            </View>
            {loaded === false && !busy && <Pressable accessibilityRole="button" onPress={() => {
              setStatus({}); setAttempt(n => n + 1);
            }} style={s.retry}>
              <Text weight="bold" style={s.link}>Map unavailable · Retry</Text>
            </Pressable>}
            <View style={[s.controls, compact && s.shortControls]}>
              <Pressable accessibilityLabel="Centre on my location" accessibilityRole="button" style={s.control}
                disabled={locating} accessibilityState={{ busy: locating }} onPress={centreOnPhone}>
                {locating ? <ActivityIndicator color={colors.blue} /> : <Icon name="my_location" color={colors.blue} />}
              </Pressable>
              <Pressable accessibilityLabel="Zoom in" accessibilityRole="button" style={s.control}
                onPress={() => zoomBy(1)} disabled={zoom === maxZoom}><Icon name="add" /></Pressable>
              <Pressable accessibilityLabel="Zoom out" accessibilityRole="button" style={s.control}
                onPress={() => zoomBy(-1)} disabled={zoom === minZoom}><Icon name="remove" /></Pressable>
            </View>
            <Pressable accessibilityRole="link" style={s.attribution}
              onPress={() => void Linking.openURL("https://www.openstreetmap.org/copyright").catch(() => {})}>
              <Text style={s.credit}>© OpenStreetMap contributors</Text>
            </Pressable>
          </View>
          <View style={[s.footer, compact && s.shortFooter]}>
            <View style={s.row}>
              <View style={s.badge}><Icon name={place?.store ? "storefront" : "location_on"} color={colors.blue} filled /></View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={2} weight="bold" accessibilityLiveRegion="polite" style={s.name}>{title}</Text>
                <Text numberOfLines={1} style={s.coordinates}>{coordinates}</Text>
              </View>
              {(loaded === undefined || canResolve) && !busy && <ActivityIndicator color={colors.blue} />}
            </View>
            {showShops && !!place?.nearby?.length && <View style={s.row}>
              <Text weight="medium" style={s.note}>Nearby</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.shops}>
                {place.nearby.map(shop => <Pressable accessibilityRole="button" key={shop.store}
                  onPress={() => choose(shop)} style={s.chip}>
                  <Text numberOfLines={1} weight="bold" style={s.link}>{shop.store}</Text>
                </Pressable>)}
              </ScrollView>
            </View>}
            {!!notice && <Text accessibilityLiveRegion="polite" style={s.note}>{notice}</Text>}
            <Text style={s.note}>{!resolving && !place ? "Enter the address next. " : ""}This pin will be public.</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Confirm pin" disabled={!ready} accessibilityState={{ disabled: !ready }}
              onPress={() => confirm(centre, place)} style={[s.confirm, !ready && { opacity: 0.5 }]}>
              <Text weight="bold" style={s.confirmText}>{canResolve ? "Looking up address…" : "Confirm pin"}</Text>
            </Pressable>
          </View>
          {term.length >= 2 && <KeyboardAvoidingView style={s.overlay} behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={() => { Keyboard.dismiss(); setQuery(""); }} />
            <ScrollView keyboardShouldPersistTaps="handled" style={s.results}>
              <PlaceSuggestions key={term} field="area" city={city} query={term} select={choose} />
            </ScrollView>
          </KeyboardAvoidingView>}
          </View>
        </SafeAreaView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.white },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 9, gap: 8 },
  title: { fontSize: 19, letterSpacing: -0.6, flex: 1 },
  preview: { flexDirection: "row", gap: 4, alignItems: "center", paddingHorizontal: 4, minHeight: 44 },
  search: { marginHorizontal: 15, backgroundColor: colors.bg, borderRadius: 15, flexDirection: "row", alignItems: "center",
    paddingHorizontal: 13, gap: 9, marginBottom: 12, borderColor: colors.line, borderWidth: 1 },
  input: { flex: 1, minWidth: 0, fontSize: 15, minHeight: 46, fontFamily: "medium", color: colors.ink, outlineWidth: 0 },
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: "#15243D44", paddingHorizontal: 15 },
  results: { flexGrow: 0, backgroundColor: colors.white, borderRadius: 15, maxHeight: 290 },
  map: { flex: 1, overflow: "hidden", backgroundColor: "#E7EDF2", alignItems: "center" },
  tip: { position: "absolute", top: 16, backgroundColor: colors.ink, paddingHorizontal: 15, paddingVertical: 9, borderRadius: 22 },
  hint: { color: colors.white, fontSize: 13 },
  pin: { position: "absolute", alignItems: "center", top: "50%", marginTop: -44 },
  halo: { position: "absolute", top: "50%", marginTop: -20, height: 40, width: 40, borderRadius: 20,
    backgroundColor: "#245AE71A", borderColor: "#245AE755", borderWidth: 1 },
  dot: { position: "absolute", top: "50%", marginTop: -3, backgroundColor: colors.ink, width: 7, height: 7, borderRadius: 5 },
  eye: { width: 12, height: 12, position: "absolute", top: 13, backgroundColor: colors.white, borderRadius: 6 },
  controls: { position: "absolute", bottom: 32, right: 14, gap: 7 },
  shortControls: { bottom: 23, gap: 3, right: 9 },
  control: { width: 44, height: 44, borderRadius: 15, backgroundColor: colors.white, justifyContent: "center", alignItems: "center",
    borderWidth: 1, borderColor: colors.line },
  attribution: { position: "absolute", bottom: 0, right: 0, paddingHorizontal: 6, paddingVertical: 3, backgroundColor: "#FFFFFFEE" },
  credit: { fontSize: 11 },
  retry: { position: "absolute", top: "35%", padding: 12, borderRadius: 12, backgroundColor: colors.white },
  link: { color: colors.blue, fontSize: 13 },
  footer: { paddingHorizontal: 18, paddingVertical: 15, gap: 11 },
  shortFooter: { paddingVertical: 9, paddingHorizontal: 14, gap: 6 },
  badge: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  shops: { alignItems: "center", gap: 7 },
  chip: { justifyContent: "center", minHeight: 40, paddingHorizontal: 11, borderRadius: 14, backgroundColor: colors.soft, maxWidth: 220 },
  row: { flexDirection: "row", gap: 9, alignItems: "center" },
  name: { fontSize: 16 },
  coordinates: { fontSize: 13, color: colors.muted, marginTop: 2 },
  note: { fontSize: 13, color: colors.muted, lineHeight: 19 },
  confirm: { minHeight: 50, alignItems: "center", justifyContent: "center", borderRadius: 16, backgroundColor: colors.blue },
  confirmText: { color: colors.white, fontSize: 16 },
});
