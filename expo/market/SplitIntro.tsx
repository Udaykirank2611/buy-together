import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, Icon, Text } from "./ui";
import { PhotoButton } from "./PhotoViewer";

const splitPhoto = require("../assets/split-community.webp");

const steps = [
  { icon: "local_offer", title: "Pick an offer", detail: "Check the price per piece, pickup area and expiry date." },
  { icon: "shopping_bag", title: "Reserve your share", detail: "Choose how many pieces you want. You’ll see your total before you confirm." },
  { icon: "chat_bubble", title: "Arrange pickup", detail: "Chat with the seller to agree on a meeting place and pay them directly." },
];

export function SplitIntro() {
  const [open, setOpen] = useState(false);
  const { bottom } = useSafeAreaInsets();
  const compact = useWindowDimensions().width < 360;
  return <>
    <View style={s.hero}>
      <PhotoButton source={splitPhoto} title="Split a deal" label="View split offer photo" style={s.image}>
        <Image source={splitPhoto} contentFit="cover" contentPosition="top" style={StyleSheet.absoluteFill} />
      </PhotoButton>
      <LinearGradient pointerEvents="none" colors={["#FFB48E", "#FFB48E00"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.blend} />
      <Pressable accessibilityRole="button" accessibilityLabel="How split offers work" style={s.explainer} onPress={() => setOpen(true)}>
        <Text weight="heading" maxFontSizeMultiplier={1.2} style={[s.headline, compact && s.compact]}>Split a deal with someone nearby</Text>
        <View style={s.learn}>
          <Text weight="bold" style={s.learnText}>How it works</Text>
          <Icon name="arrow_forward" color={colors.white} size={16} />
        </View>
      </Pressable>
    </View>
    <Modal visible={open} animationType="fade" transparent onRequestClose={() => setOpen(false)}>
      <View style={s.overlay}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close" onPress={() => setOpen(false)} />
        <ScrollView style={s.sheet} contentContainerStyle={[s.body, { paddingBottom: bottom + 20 }]}>
          <Text accessibilityRole="header" weight="heading" style={s.title}>How split offers work</Text>
          {steps.map(step => <View key={step.title} style={s.step}>
            <View style={s.icon}><Icon name={step.icon} color={colors.blue} size={23} /></View>
            <View style={s.explanation}>
              <Text weight="bold" style={s.stepName}>{step.title}</Text>
              <Text style={s.caption}>{step.detail}</Text>
            </View>
          </View>)}
          <Pressable accessibilityRole="button" style={s.close} onPress={() => setOpen(false)}>
            <Text weight="bold" style={s.buttonText}>Got it</Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  </>;
}

const s = StyleSheet.create({
  hero: { marginTop: 17, marginHorizontal: 18, padding: 18, gap: 14, minHeight: 175, justifyContent: "center", alignItems: "flex-start", borderRadius: 22, overflow: "hidden", backgroundColor: "#FFB48E" },
  image: { position: "absolute", right: 0, top: 0, bottom: 0, width: "52%" },
  blend: { position: "absolute", left: "47%", top: 0, bottom: 0, width: "13%" },
  explainer: { width: "54%", alignItems: "flex-start", gap: 14 },
  headline: { fontSize: 21, letterSpacing: -0.75, lineHeight: 26 },
  compact: { fontSize: 17, lineHeight: 22 },
  learn: { backgroundColor: colors.ink, paddingVertical: 10, paddingHorizontal: 13, flexDirection: "row", gap: 7, alignItems: "center", borderRadius: 22 },
  learnText: { fontSize: 12.5, color: colors.white },
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "#10234277" },
  sheet: { borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: colors.white, maxHeight: "90%", flexGrow: 0 },
  body: { paddingHorizontal: 22, paddingTop: 24, gap: 22 },
  title: { fontSize: 22, letterSpacing: -0.7 },
  step: { flexDirection: "row", gap: 14 },
  icon: { backgroundColor: colors.soft, borderRadius: 16, width: 46, height: 46, justifyContent: "center", alignItems: "center" },
  explanation: { flex: 1, gap: 4 },
  stepName: { fontSize: 16 },
  caption: { fontSize: 14, lineHeight: 21, color: colors.muted },
  close: { borderRadius: 16, alignItems: "center", padding: 15, backgroundColor: colors.blue },
  buttonText: { color: colors.white, fontSize: 16 },
});
