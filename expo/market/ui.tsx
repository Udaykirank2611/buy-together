import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text as NativeText, View, useWindowDimensions, type TextProps, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { Manrope_400Regular } from "@expo-google-fonts/manrope/400Regular";
import { Manrope_600SemiBold } from "@expo-google-fonts/manrope/600SemiBold";
import { Manrope_800ExtraBold } from "@expo-google-fonts/manrope/800ExtraBold";
import { Poppins_700Bold } from "@expo-google-fonts/poppins/700Bold";
import { MaterialSymbols_400Regular } from "@expo-google-fonts/material-symbols/400Regular";
import { MaterialSymbols_400Regular_Filled } from "@expo-google-fonts/material-symbols/400Regular_Filled";
import Svg, { Path } from "react-native-svg";

export const colors = {
  ink: "#15243D", blue: "#245AE7", muted: "#60718A", line: "#E1E7EF",
  bg: "#F6F8FC", soft: "#EDF3FF", white: "#FFFFFF", green: "#087F5B", red: "#BD3244",
};

export const fonts = {
  regular: Manrope_400Regular, medium: Manrope_600SemiBold, bold: Manrope_800ExtraBold,
  heading: Poppins_700Bold, symbols: MaterialSymbols_400Regular, filled: MaterialSymbols_400Regular_Filled,
};

export function Text({ weight = "regular", style, ...props }: TextProps & {
  weight?: "regular" | "medium" | "bold" | "heading";
}) {
  return <NativeText {...props} style={[{ color: colors.ink, fontFamily: weight }, style]} />;
}

export function Icon({ name, size = 23, color = colors.ink, filled = false }: {
  name: string; size?: number; color?: string; filled?: boolean;
}) {
  return <NativeText allowFontScaling={false} aria-hidden numberOfLines={1} style={{
    fontFamily: filled ? "filled" : "symbols", fontSize: size, lineHeight: size, color,
    includeFontPadding: false, textAlign: "center",
  }}>{name}</NativeText>;
}

export function Wordmark() {
  const { width } = useWindowDimensions();
  return (
    <View accessibilityLabel="Dealationship" accessible style={s.brand}>
      <Svg width={34} height={33} viewBox="0 0 42 40" fill="none">
        <Path d="M7 14h19l1.9 18.1a2 2 0 0 1-2 2.2H5.2a2 2 0 0 1-2-2.2L5 15.8A2 2 0 0 1 7 14Z" fill="#3265ed" opacity=".88" />
        <Path d="M15.1 14V10a5.6 5.6 0 0 1 11.2 0v4" stroke="#3265ed" strokeWidth="2.9" strokeLinecap="round" />
        <Path d="m19 14 16.3-1.4a2 2 0 0 1 2.2 1.7L40 29.7a2 2 0 0 1-1.9 2.3l-17.4 1.6a2 2 0 0 1-2.2-1.8l-1.4-15.7A2 2 0 0 1 19 14Z" fill="#3265ed" stroke="white" strokeWidth="1.8" />
        <Path d="m23 17-.4-4.6a4 4 0 0 1 8-.8l.4 4.7" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
      </Svg>
      <Text weight="heading" maxFontSizeMultiplier={1.1} style={[s.brandName, width < 360 && { fontSize: 19 }]}>Deal<NativeText style={{ color: "#285be0" }}>ationship</NativeText></Text>
    </View>
  );
}

const rupees = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
export const money = (amount: number) => "₹" + rupees.format(amount);

const vehiclePhotos: Record<string, number> = {
  "/images/car.webp": require("../assets/car.webp"),
  "/images/seltos.webp": require("../assets/seltos.webp"),
  "/images/xuv.webp": require("../assets/xuv.webp"),
  "/images/nexon.webp": require("../assets/nexon.webp"),
  "/images/fronx.webp": require("../assets/fronx.webp"),
  "/images/city.webp": require("../assets/city.webp"),
};

const mediaOrigin = (process.env.EXPO_PUBLIC_LOVABLE_API_URL || "").replace(/\/+$/, "");

export function Photo({ uri, style, type }: {
  uri?: string; style: StyleProp<ViewStyle>; type: "group" | "offer" | "room";
}) {
  const [failed, setFailed] = useState<string>();
  const source = uri && (vehiclePhotos[uri] || (/^https:\/\//i.test(uri) ? uri :
    mediaOrigin && /^\/(api\/public\/media\/listing-images|images)\//.test(uri) ? mediaOrigin + uri : null));
  return (
    <View style={[s.photo, style]}>
      <Icon name={type === "room" ? "home" : type === "offer" ? "local_offer" : "shopping_bag"} color="#6F89BC" size={36} />
      {!!source && failed !== uri &&
        <Image style={StyleSheet.absoluteFill} source={source} contentFit="cover" recyclingKey={uri} onError={() => setFailed(uri)} />}
    </View>
  );
}

export function Empty({ icon, title, message, action, onPress }: {
  icon: string; title: string; message?: string; action?: string; onPress?: () => void;
}) {
  return <View style={s.empty}>
    <View style={s.stateIcon}><Icon name={icon} size={32} color={colors.blue} /></View>
    <Text weight="heading" style={s.title}>{title}</Text>
    {message && <Text style={s.message}>{message}</Text>}
    {onPress && action && <Pressable onPress={onPress} accessibilityRole="button" style={s.button}>
      <Text weight="bold" style={{ color: colors.white }}>{action}</Text>
    </Pressable>}
  </View>;
}

export function Loading() {
  return <View style={s.empty}><ActivityIndicator accessibilityLabel="Loading" color={colors.blue} size="large" /></View>;
}

const s = StyleSheet.create({
  brand: { flexDirection: "row", alignItems: "center", gap: 6 },
  brandName: { fontSize: 23, letterSpacing: -1.45 },
  photo: { backgroundColor: "#E7EEFA", justifyContent: "center", alignItems: "center", overflow: "hidden" },
  empty: { paddingHorizontal: 28, paddingVertical: 48, flexGrow: 1, justifyContent: "center", alignItems: "center", gap: 10 },
  stateIcon: { width: 68, height: 68, borderRadius: 34, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  title: { fontSize: 20, letterSpacing: -0.6, textAlign: "center" },
  message: { color: colors.muted, lineHeight: 22, fontSize: 15, textAlign: "center", maxWidth: 315 },
  button: { marginTop: 12, backgroundColor: colors.blue, borderRadius: 15, paddingVertical: 14, paddingHorizontal: 24 },
});
