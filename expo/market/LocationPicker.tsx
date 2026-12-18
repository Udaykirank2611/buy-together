import { useState } from "react";
import {
  ActivityIndicator, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDiscoveryLocation } from "./Location";
import { colors, Icon, Text } from "./ui";

const messages = {
  blocked: Platform.OS === "web"
    ? "Allow location access in your browser or choose a city below."
    : "Allow location access in settings or choose a city below.",
  denied: "Location access is off. You can still choose a city.",
  unavailable: "We couldn’t find your location. Try again or choose a city.",
};

export function LocationPicker({ cities }: { cities: string[] }) {
  const { city, current, locating, issue, locate, choose } = useDiscoveryLocation();
  const [open, setOpen] = useState(false);
  const [settingsFailed, setSettingsFailed] = useState(false);
  const { bottom } = useSafeAreaInsets();
  const compact = useWindowDimensions().width < 370;
  const label = locating ? "Locating…" : current ? "My location" : city || (issue ? "Choose city" : "All cities");
  const needsSettings = issue === "blocked" && Platform.OS !== "web";
  const action = locating ? "Finding your location…" : needsSettings ? "Open settings" : "Use my current location";

  async function useCurrent() {
    if (needsSettings) {
      try {
        await Linking.openSettings();
        setOpen(false);
      } catch {
        setSettingsFailed(true);
      }
    } else if (await locate()) {
      setOpen(false);
    }
  }

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={"Change location, " + label}
        accessibilityState={{ expanded: open, busy: locating }}
        onPress={() => { setSettingsFailed(false); setOpen(true); }} style={s.location}>
        {locating ? <ActivityIndicator size="small" color={colors.blue} /> :
          <Icon name={current ? "my_location" : "location_on"} size={compact ? 16 : 18} color={colors.blue} filled />}
        <Text weight="bold" numberOfLines={compact ? 2 : 1} maxFontSizeMultiplier={1.2}
          style={[s.city, compact && s.compactCity]}>{label}</Text>
        {!compact && <Icon name="expand_more" size={17} color={colors.muted} />}
      </Pressable>
      <Modal animationType="fade" transparent visible={open} onRequestClose={() => setOpen(false)}>
        <View style={s.shade}>
          <Pressable accessible={false} onPress={() => setOpen(false)} style={StyleSheet.absoluteFill} />
          <View accessibilityViewIsModal style={[s.sheet, { paddingBottom: bottom + 12 }]}>
            <View style={s.header}>
              <Text accessibilityRole="header" weight="heading" style={s.title}>Choose location</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" style={s.close} onPress={() => setOpen(false)}>
                <Icon name="close" />
              </Pressable>
            </View>
            <ScrollView>
              <Pressable accessibilityRole="button" accessibilityState={{ selected: current, busy: locating, disabled: locating }}
                disabled={locating} onPress={useCurrent} style={({ pressed }) => [s.action, pressed && s.pressed]}>
                {locating ? <ActivityIndicator color={colors.blue} /> :
                  <Icon name={needsSettings ? "settings" : "my_location"} color={colors.blue} size={21} />}
                <Text weight="bold" style={s.actionText}>{action}</Text>
                {current && !locating && <Icon name="check" color={colors.blue} size={20} />}
              </Pressable>
              {issue && !locating && (
                <Text accessibilityLiveRegion="polite" style={s.note}>
                  {needsSettings && settingsFailed ? "Open your phone’s settings to allow location access." : messages[issue]}
                </Text>
              )}
              <Text weight="bold" style={s.section}>Choose a city</Text>
              <Text style={s.note}>Distances use the city centre when you select a city.</Text>
              {["", ...cities].map(option => {
                const selected = !current && option === city;
                return (
                  <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected }}
                    style={({ pressed }) => [s.option, pressed && s.pressed]}
                    onPress={() => { choose(option); setOpen(false); }}>
                    <Text weight={selected ? "bold" : "medium"} style={[s.optionText, selected && s.selected]}>
                      {option || "All cities"}
                    </Text>
                    {selected && <Icon name="check" color={colors.blue} />}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  location: { flexDirection: "row", alignItems: "center", gap: 3, minHeight: 44, flexShrink: 1 },
  city: { fontSize: 13, flexShrink: 1 },
  compactCity: { fontSize: 12 },
  shade: { flex: 1, backgroundColor: "#10234277", justifyContent: "flex-end", alignItems: "center" },
  sheet: {
    backgroundColor: colors.white, width: "100%", maxWidth: 680, maxHeight: "85%",
    paddingTop: 12, paddingHorizontal: 20, borderTopLeftRadius: 24, borderTopRightRadius: 24,
  },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  title: { fontSize: 20, letterSpacing: -0.7, flexShrink: 1 },
  close: { width: 44, height: 44, marginRight: -10, alignItems: "center", justifyContent: "center" },
  action: {
    flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.soft,
    paddingHorizontal: 14, paddingVertical: 14, borderRadius: 15,
  },
  actionText: { flex: 1, color: colors.blue, fontSize: 15 },
  pressed: { opacity: 0.65 },
  section: { marginTop: 22, fontSize: 16 },
  note: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 6, marginBottom: 4 },
  option: {
    minHeight: 54, flexDirection: "row", gap: 10, alignItems: "center",
    paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line,
  },
  optionText: { flex: 1, fontSize: 16 },
  selected: { color: colors.blue },
});
