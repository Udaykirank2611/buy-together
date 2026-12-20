import type { ReactNode } from "react";
import {
  ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, View, useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, Icon, Text } from "./ui";
import { useKeyboardInset } from "./useKeyboardInset";

type Props = {
  children: ReactNode;
  title: string;
  stages: string[];
  step: number;
  error: string;
  notice: string;
  busy: boolean;
  uploading: boolean;
  nextLabel: string;
  previous: () => void;
  goTo: (step: number) => void;
  save: () => void;
  next: () => void;
};

export function AdWizardLayout({
  children, title, stages, step, error, notice, busy, uploading, nextLabel, previous, goTo, save, next,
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
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" disabled={busy}
          onPress={() => act(previous)} style={s.back}>
          <Icon name="arrow_back" size={22} />
        </Pressable>
        <Text accessibilityRole="header" weight="heading" numberOfLines={1} style={s.title}>{title}</Text>
      </View>
      <ScrollView key={step} style={s.scroll} contentContainerStyle={s.form} keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
        <View style={s.steps}>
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
        </View>
        <View style={s.heading}>
          <Text weight="bold" style={s.kicker}>Step {step + 1} of {stages.length}</Text>
          <Text accessibilityRole="header" weight="heading" style={s.stage}>{stages[step]}</Text>
        </View>
        {children}
      </ScrollView>
      {/* Keep every action in the safe area even when the form or validation message is long. */}
      <View style={[s.footer, compact && s.narrow]}>
        {!!message && (
          <ScrollView key={message} style={s.feedback} keyboardShouldPersistTaps="handled">
            <Text accessibilityRole={error ? "alert" : undefined} accessibilityLiveRegion="polite"
              weight="medium" style={[s.message, error ? s.error : s.green]}>{message}</Text>
          </ScrollView>
        )}
        <View style={s.actions}>
          <Pressable accessibilityRole="button" accessibilityLabel="Save draft" disabled={pending}
            onPress={() => act(save)} style={({ pressed }) => [s.action, (pending || pressed) && s.dim]}>
            {!compact && <Icon name="save" size={18} color={colors.blue} />}
            <Text weight="bold" maxFontSizeMultiplier={1.2} style={[s.label, s.blue]}>Save draft</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={backLabel} disabled={busy}
            onPress={() => act(previous)} style={({ pressed }) => [s.action, s.secondary, (busy || pressed) && s.dim]}>
            <Text weight="bold" maxFontSizeMultiplier={1.2} style={s.label}>{backLabel}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={nextLabel} disabled={pending}
            accessibilityState={{ busy: pending, disabled: pending }}
            onPress={() => act(next)} style={({ pressed }) => [s.action, s.primary, pressed && s.dim]}>
            {pending ? <ActivityIndicator color={colors.white} accessibilityLabel={uploading ? "Uploading photo" : "Saving"} /> : (
              <>
                <Text weight="bold" maxFontSizeMultiplier={1.2} style={[s.label, s.white]}>{nextLabel}</Text>
                {!compact && <Icon name="arrow_forward" size={18} color={colors.white} />}
              </>
            )}
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, minHeight: 0, width: "100%", maxWidth: 680, alignSelf: "center", backgroundColor: colors.white },
  header: { flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 8 },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, fontSize: 20, letterSpacing: -0.65 },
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
  narrow: { paddingHorizontal: 12 },
  feedback: { maxHeight: 60, flexGrow: 0 },
  message: { fontSize: 13, lineHeight: 19 },
  error: { color: colors.red },
  green: { color: colors.green },
  actions: { flexDirection: "row", gap: 10 },
  action: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5,
    paddingVertical: 8, borderRadius: 14 },
  secondary: { paddingHorizontal: 12, borderWidth: 1, borderColor: colors.line },
  primary: { flex: 1, paddingHorizontal: 6, backgroundColor: colors.blue },
  label: { fontSize: 14, flexShrink: 1, textAlign: "center" },
  white: { color: colors.white },
  blue: { color: colors.blue },
  dim: { opacity: 0.6 },
});
