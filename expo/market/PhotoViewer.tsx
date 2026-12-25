import { useState, type ReactNode } from "react";
import { ActivityIndicator, Keyboard, Modal, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  GestureDetector, GestureHandlerRootView, useCompetingGestures, usePanGesture, usePinchGesture, useTapGesture,
} from "react-native-gesture-handler";
import Animated, { cancelAnimation, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { colors, Icon, Text } from "./ui";

type Source = string | number;
type PhotoProps = { source: Source; title: string; privatePhoto?: boolean; sources?: Source[] };
const maxZoom = 5;

export function PhotoButton({ source, sources, title, privatePhoto, children, style, label, badge }: PhotoProps & {
  children: ReactNode; style: StyleProp<ViewStyle>; label?: string; badge?: "corner" | "hero";
}) {
  const [open, setOpen] = useState(false);
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={label || "View photo of " + title}
      accessibilityHint="Opens full screen with zoom controls" style={style}
      onPress={() => { Keyboard.dismiss(); setOpen(true); }}>
      {children}
      {badge && <View pointerEvents="none" style={[s.badge, badge === "hero" ? s.heroBadge : s.corner]}>
        <Icon name="fullscreen" color={colors.white} size={badge === "hero" ? 22 : 18} />
      </View>}
    </Pressable>
    {open && <PhotoViewer source={source} sources={sources} title={title} privatePhoto={privatePhoto} close={() => setOpen(false)} />}
  </>;
}

export function PhotoViewer({ source, sources, title, privatePhoto, close }: PhotoProps & { close: () => void }) {
  const [index, setIndex] = useState(() => Math.max(0, sources?.indexOf(source) ?? 0));
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [percent, setPercent] = useState(100);
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [ratio, setRatio] = useState(1);
  const { width, height } = frame;
  const fitWidth = Math.min(width, height * ratio);
  const fitHeight = Math.min(height, width / ratio);
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const start = useSharedValue({ scale: 1, x: 0, y: 0, anchorX: 0, anchorY: 0 });
  const ready = state === "ready";

  // Clamp to the actual fitted image so wide or tall photos never pan into empty space.
  const place = (zoom: number, dx: number, dy: number, animate = false) => {
    "worklet";
    const maxX = Math.max(0, (fitWidth * zoom - width) / 2);
    const maxY = Math.max(0, (fitHeight * zoom - height) / 2);
    const left = Math.min(maxX, Math.max(-maxX, dx));
    const top = Math.min(maxY, Math.max(-maxY, dy));
    scale.value = animate ? withTiming(zoom, { duration: 180 }) : zoom;
    x.value = animate ? withTiming(left, { duration: 180 }) : left;
    y.value = animate ? withTiming(top, { duration: 180 }) : top;
  };
  const zoomTo = (zoom: number, cx = 0, cy = 0) => {
    "worklet";
    const factor = zoom / scale.value;
    place(zoom, cx + (x.value - cx) * factor, cy + (y.value - cy) * factor, true);
  };
  const begin = (anchorX = 0, anchorY = 0) => {
    "worklet";
    cancelAnimation(scale);
    cancelAnimation(x);
    cancelAnimation(y);
    start.value = { scale: scale.value, x: x.value, y: y.value, anchorX, anchorY };
  };
  const pinch = usePinchGesture({
    enabled: ready,
    onActivate: e => {
      "worklet";
      begin(e.focalX - width / 2, e.focalY - height / 2);
    },
    onUpdate: e => {
      "worklet";
      const base = start.value;
      const next = Math.max(1, Math.min(maxZoom, base.scale * e.scale));
      const factor = next / base.scale;
      place(next, e.focalX - width / 2 + (base.x - base.anchorX) * factor,
        e.focalY - height / 2 + (base.y - base.anchorY) * factor);
    },
  });
  const pan = usePanGesture({
    enabled: ready, minDistance: 5, maxPointers: 1,
    onActivate: () => { "worklet"; begin(); },
    onUpdate: e => {
      "worklet";
      place(start.value.scale, start.value.x + e.translationX, start.value.y + e.translationY);
    },
  });
  const doubleTap = useTapGesture({
    enabled: ready, numberOfTaps: 2, maxDelay: 300, maxDistance: 12,
    onActivate: e => {
      "worklet";
      zoomTo(scale.value > 1 ? 1 : 2.5, e.x - width / 2, e.y - height / 2);
    },
  });
  const gestures = useCompetingGestures(pinch, pan, doubleTap);
  const transform = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }],
  }));
  useAnimatedReaction(() => Math.round(scale.value * 100), (level, previous) => {
    if (level !== previous) scheduleOnRN(setPercent, level);
  });

  function movePhoto(direction: number) {
    if (!sources?.length) return;
    setIndex(i => (i + sources.length + direction) % sources.length);
    setState("loading");
    setRatio(1);
    place(1, 0, 0);
  }
  return <Modal visible animationType="fade" presentationStyle="fullScreen" onRequestClose={close}>
    <GestureHandlerRootView style={s.root}>
      <SafeAreaView style={s.root} accessibilityViewIsModal onAccessibilityEscape={close}>
        <View style={s.header}>
          <Text style={s.title} weight="bold" numberOfLines={2} accessibilityRole="header">{title}</Text>
          {sources && sources.length > 1 && <View style={s.pages}>
            <Pressable accessibilityRole="button" accessibilityLabel="Previous photo" style={s.button} onPress={() => movePhoto(-1)}>
              <Icon name="chevron_left" color={colors.white} />
            </Pressable>
            <Text weight="medium" style={s.white}>{index + 1}/{sources.length}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Next photo" style={s.button} onPress={() => movePhoto(1)}>
              <Icon name="chevron_right" color={colors.white} />
            </Pressable>
          </View>}
          <Pressable accessibilityRole="button" accessibilityLabel="Close photo" onPress={close} style={[s.button, s.close]}>
            <Icon name="close" color={colors.white} />
          </Pressable>
        </View>
        <GestureDetector gesture={gestures}>
          <View style={s.canvas} collapsable={false} accessibilityRole="image" accessibilityLabel={title}
            onLayout={({ nativeEvent: { layout } }) => {
              if (layout.width !== width || layout.height !== height) {
                setFrame({ width: layout.width, height: layout.height });
                place(1, 0, 0);
              }
            }}>
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, transform]}>
              <Image key={index} source={sources?.[index] ?? source} style={StyleSheet.absoluteFill} contentFit="contain"
                cachePolicy={privatePhoto ? "none" : "memory-disk"}
                onLoad={event => {
                  const image = event.source;
                  if (image.width && image.height) setRatio(image.width / image.height);
                  setState("ready");
                }}
                onError={() => setState("failed")} />
            </Animated.View>
            {state === "loading" && <ActivityIndicator accessibilityLabel="Loading photo" color={colors.white} />}
            {state === "failed" && <Text style={s.white} accessibilityRole="alert">Photo unavailable. Close and try again.</Text>}
          </View>
        </GestureDetector>
        <View style={s.footer}>
          <View style={s.controls}>
            <Pressable accessibilityRole="button" accessibilityLabel="Zoom out" disabled={percent <= 100 || !ready}
              onPress={() => zoomTo(Math.max(1, scale.value / 1.5))} style={s.button}>
              <Icon name="remove" color={percent <= 100 ? "#8390A3" : colors.white} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Reset zoom" accessibilityValue={{ text: percent + "%" }}
              onPress={() => zoomTo(1)} style={[s.button, s.reset]}>
              <Text weight="bold" style={s.white}>{percent}%</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Zoom in" disabled={percent >= maxZoom * 100 || !ready}
              onPress={() => zoomTo(Math.min(maxZoom, scale.value * 1.5))} style={s.button}>
              <Icon name="add" color={percent >= maxZoom * 100 || !ready ? "#8390A3" : colors.white} />
            </Pressable>
          </View>
          <Text style={s.help}>{percent > 100 ? "Drag to move · Tap percentage to reset" : "Pinch or double-tap to zoom"}</Text>
        </View>
      </SafeAreaView>
    </GestureHandlerRootView>
  </Modal>;
}

const s = StyleSheet.create({
  badge: { position: "absolute", borderRadius: 22, backgroundColor: "#081326AA", alignItems: "center", justifyContent: "center" },
  corner: { bottom: 6, right: 6, width: 24, height: 24 },
  heroBadge: { top: 13, right: 59, width: 38, height: 38 },
  root: { flex: 1, backgroundColor: "#090F1C" },
  header: { paddingHorizontal: 18, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 14 },
  pages: { flexDirection: "row", alignItems: "center" },
  title: { color: colors.white, flex: 1, fontSize: 16 },
  button: { width: 46, height: 46, alignItems: "center", justifyContent: "center" },
  close: { borderRadius: 23, backgroundColor: "#202B40" },
  canvas: { flex: 1, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  footer: { alignItems: "center", gap: 12, paddingVertical: 18 },
  controls: { flexDirection: "row", alignItems: "center", backgroundColor: "#202B40", padding: 4, borderRadius: 28 },
  white: { color: colors.white },
  reset: { width: 80, backgroundColor: "#30415E", borderRadius: 23 },
  help: { color: "#B6C3D9", textAlign: "center", fontSize: 13 },
});
