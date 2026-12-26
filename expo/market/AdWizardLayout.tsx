import type { ReactNode } from "react";
import {
  ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, TouchableOpacity, View, useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, Icon, Text } from "./ui";
import { useKeyboardInset } from "./useKeyboardInset";

type Props = {
  children: ReactNode;
  title: string;
  stages?: string[];
  step?: number;
  error: string;
  notice?: string;
  busy: boolean;
  uploading?: boolean;
  nextLabel: string;
  previous: () => void;
  goTo?: (step: number) => void;
  save?: () => void;
  next: () => void;
};

export function AdWizardLayout({
  children, title, stages, step = 0, error, notice, busy, uploading = false, nextLabel, previous, goTo, save, next,
}: Props) {
  const { width, fontScale } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const compact = width < 365 || fontScale > 1.1;
  const pending = busy || uploading;
  const backLabel = step === 0 ? "Cancel" : "Back";
  const message = error || notice;

  function act(callback: () => void) {
    Keyboard.dismiss();
    callback();
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "web" ? undefined : "padding"}
      style={[s.page, keyboard > 0 && { paddingBottom: Math.max(0, keyboard - bottom) }]}>
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" disabled={pending}
          onPress={() => act(previous)} style={s.back}>
          <Icon name="arrow_back" size={22} />
        </Pressable>
        <Text accessibilityRole="header" weight="heading" numberOfLines={2} maxFontSizeMultiplier={1.3}
          style={[s.title, compact && s.compactTitle]}>{title}</Text>
        {save && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Save draft" disabled={pending}
          onPress={() => act(save)} style={[s.save, pending && s.dim]}>
          {!compact && <Icon name="save" size={18} color={colors.blue} />}
          <Text weight="bold" maxFontSizeMultiplier={1.2} style={[s.label, s.blue]}>Save draft</Text>
        </TouchableOpacity>}
      </View>
      <ScrollView key={step} style={s.scroll} contentContainerStyle={s.form} keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
        {stages && goTo && <View style={s.steps}>
          {stages.map((stage, index) => {
            const current = index === step;
            const done = index < step;
            return (
              <Pressable key={stage} accessibilityRole="button" accessibilityLabel={"Step " + (index + 1) + ", " + stage}
                accessibilityState={{ selected: current, disabled: !done || pending }} disabled={!done || pending}
                onPress={() => act(() => goTo(index))} style={[s.step, current && s.selected]}>
                <View style={[s.circle, done && s.complete, current && s.active]}>
                  <Text weight="bold" maxFontSizeMultiplier={1.2} style={[s.number, done && s.green, current && s.white]}>
                    {index + 1}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>}
        {stages && <View style={s.heading}>
          <Text weight="bold" style={s.kicker}>Step {step + 1} of {stages.length}</Text>
          <Text accessibilityRole="header" weight="heading" style={s.stage}>{stages[step]}</Text>
        </View>}
        {children}
      </ScrollView>
      {/* NativeWind drops Pressable style callbacks on device. Keep the layout in static styles. */}
      <View style={s.footer}>
        {!!message && (
          <ScrollView key={message} style={s.feedback} keyboardShouldPersistTaps="handled">
            <Text accessibilityRole={error ? "alert" : undefined} accessibilityLiveRegion="polite"
              weight="medium" style={[s.message, error ? s.error : s.green]}>{message}</Text>
          </ScrollView>
        )}
        <View style={s.actions}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={backLabel} disabled={pending}
            onPress={() => act(previous)} style={[s.action, s.secondary, pending && s.dim]}>
            <Text weight="bold" maxFontSizeMultiplier={1.2} style={s.label}>{backLabel}</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={nextLabel} disabled={pending}
            accessibilityState={{ busy: pending, disabled: pending }}
            onPress={() => act(next)} style={[s.action, s.primary]}>
            {pending ? <ActivityIndicator color={colors.white} accessibilityLabel={uploading ? "Uploading photo" : "Saving"} /> : (
              <>
                <Text weight="bold" maxFontSizeMultiplier={1.2} style={[s.label, s.white]}>{nextLabel}</Text>
                <Icon name={stages ? "arrow_forward" : "check"} size={18} color={colors.white} />
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, minHeight: 0, width: "100%", maxWidth: 680, alignSelf: "center", backgroundColor: colors.white },
  header: { flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 16, paddingVertical: 8 },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, minWidth: 0, fontSize: 19, letterSpacing: -0.65 },
  compactTitle: { fontSize: 16 },
  save: { flexDirection: "row", gap: 5, minHeight: 44, alignItems: "center", justifyContent: "center" },
  scroll: { flex: 1, minHeight: 0 },
  form: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 24, gap: 16 },
  steps: { flexDirection: "row", borderRadius: 15, padding: 5, backgroundColor: "#F0F4F8" },
  step: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 11 },
  selected: { backgroundColor: colors.white },
  circle: { width: 27, height: 27, borderRadius: 14, borderWidth: 1, borderColor: "#C5D2DF",
    alignItems: "center", justifyContent: "center" },
  complete: { borderColor: "#A0D6C9", backgroundColor: "#E2F7F1" },
  active: { backgroundColor: colors.blue, borderColor: colors.blue },
  number: { fontSize: 13, color: colors.muted },
  heading: { gap: 2 },
  kicker: { fontSize: 13, color: colors.blue },
  stage: { fontSize: 22, letterSpacing: -0.7 },
  footer: { flexShrink: 0, gap: 8, paddingVertical: 10, paddingHorizontal: 16,
    borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  feedback: { maxHeight: 60, flexGrow: 0 },
  message: { fontSize: 13, lineHeight: 19 },
  error: { color: colors.red },
  green: { color: colors.green },
  actions: { flexDirection: "row", gap: 10 },
  action: { minHeight: 50, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    paddingVertical: 8, borderRadius: 14 },
  secondary: { flex: 1, borderWidth: 1, borderColor: colors.line },
  primary: { flex: 2, paddingHorizontal: 6, backgroundColor: colors.blue },
  label: { fontSize: 14, flexShrink: 1, textAlign: "center" },
  white: { color: colors.white },
  blue: { color: colors.blue },
  dim: { opacity: 0.6 },
});
