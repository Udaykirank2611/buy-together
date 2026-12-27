import { useEffect, useState } from "react";
import {
  ActivityIndicator, Keyboard, KeyboardAvoidingView, Linking, Modal, Platform, Pressable,
  ScrollView, StyleSheet, TextInput, TouchableOpacity, View, useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { cityName } from "./geo";
import { otherCities } from "./listings";
import { useMarket } from "./Market";
import { useDiscoveryLocation } from "./Location";
import { locations } from "./session";
import { useKeyboardInset } from "./useKeyboardInset";
import { colors, Icon, Text } from "./ui";

const messages = {
  blocked: Platform.OS === "web"
    ? "Allow location in your browser settings or select a city."
    : "Allow location access while using Dealationship.",
  denied: "Location access is off. You can still choose a city.",
  disabled: "Turn on Location Services on your phone or select a city.",
  unavailable: "We couldn’t get a reliable position. Try again or select a city.",
};

export function LocationPicker({ cities, withBell }: { cities: string[]; withBell?: boolean }) {
  const { city, detectedCity, current, locating, issue } = useDiscoveryLocation();
  const [open, setOpen] = useState(false);
  const compact = useWindowDimensions().width < (withBell ? 425 : 370);
  const label = locating && !current ? "Locating…" : current ? detectedCity || "My location"
    : city || (issue ? "Choose city" : "All cities");

  return <>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={"Change location, " + label}
      accessibilityState={{ expanded: open, busy: locating }}
      onPress={() => { Keyboard.dismiss(); setOpen(true); }}
      style={s.trigger}>
      <View style={[s.pill, compact && s.smallPill]}>
        {locating ? <ActivityIndicator size="small" color={colors.blue} /> :
          <Icon name={current ? "my_location" : "location_on"} size={compact ? 15 : 17} color={colors.blue} filled />}
        <Text weight="bold" numberOfLines={1} maxFontSizeMultiplier={1.15}
          style={[s.city, compact && s.smallCity]}>{label}</Text>
        {!compact && <Icon name="expand_more" size={16} color={colors.muted} />}
      </View>
    </TouchableOpacity>
    {open && <LocationSheet cities={cities} close={() => setOpen(false)} />}
  </>;
}

function LocationSheet({ cities, close }: { cities: string[]; close: () => void }) {
  const { cursors } = useMarket();
  const [extra, setExtra] = useState<string[]>([]);
  useEffect(() => {
    setExtra([]);
    if (!cursors.offer && !cursors.group) return;
    const controller = new AbortController();
    void Promise.all([
      cursors.offer ? otherCities("offer", controller.signal) : [],
      cursors.group ? otherCities("group", controller.signal) : [],
    ]).then(sets => {
      if (!controller.signal.aborted) setExtra(sets.flat());
    }).catch(() => { /* Keep the supported cities and locally loaded labels. */ });
    return () => controller.abort();
  }, [cursors]);
  const { city, current, detectedCity, origin, locating, issue, locate, choose } = useDiscoveryLocation();
  const [query, setQuery] = useState("");
  const [settingsFailed, setSettingsFailed] = useState(false);
  const { bottom, top } = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 360 || fontScale > 1.2;
  const keyboard = useKeyboardInset();
  const term = cityName(query).toLowerCase();
  const choices = [...new Set([...cities, ...extra])].sort();
  const results = term ? choices.filter(option => option.toLowerCase().includes(term)) : ["", ...choices];
  const needsSettings = issue === "blocked" && Platform.OS !== "web";
  const action = locating ? "Finding your location…" : needsSettings ? "Open settings" : "Use my current location";
  const precision = origin?.recent ? "Recent position" : origin?.approximate ? "Approximate position" : "Current position";
  const hint = locating ? "You can still pick a city below." : issue ? messages[issue] : current
    ? [precision, detectedCity].filter(Boolean).join(" · ") : "See distances from your phone.";

  async function useCurrent() {
    Keyboard.dismiss();
    if (needsSettings) {
      try {
        await Linking.openSettings();
        close();
      } catch {
        setSettingsFailed(true);
      }
    } else if (await locate()) close();
  }

  return (
    <Modal animationType="fade" transparent visible onRequestClose={close} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={[s.shade, { paddingTop: top + 12 }, keyboard > 0 && { paddingBottom: keyboard }]}>
        <Pressable accessible={false} onPress={close} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={[s.sheet, compact && s.compact]}>
          <View style={s.handle} />
          <View style={s.header}>
            <Text accessibilityRole="header" weight="heading" style={s.title}>Choose location</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" style={s.close} onPress={close}>
              <View style={s.closeCircle}><Icon name="close" size={19} /></View>
            </Pressable>
          </View>
          <View style={s.search}>
            <Icon name="search" color={colors.muted} size={22} />
            <TextInput accessibilityLabel="Search cities" placeholder="Search cities" placeholderTextColor={colors.muted}
              value={query} onChangeText={setQuery} autoCorrect={false} autoCapitalize="words"
              returnKeyType="search" style={s.input} onSubmitEditing={Keyboard.dismiss} />
            {!!query && <Pressable accessibilityRole="button" accessibilityLabel="Clear city search"
              hitSlop={10} onPress={() => setQuery("")}><Icon name="cancel" size={20} color={colors.muted} /></Pressable>}
          </View>
          <ScrollView key={term ? "search" : "all"} style={s.list}
            contentContainerStyle={{ paddingBottom: bottom + 18 }}
            keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
            {!term && <>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={action}
                accessibilityState={{ selected: current, busy: locating, disabled: locating }} disabled={locating}
                onPress={useCurrent} style={s.action}>
                <View style={s.compass}>
                  {locating ? <ActivityIndicator color={colors.blue} /> :
                    <Icon name={needsSettings ? "settings" : "my_location"} color={colors.blue} size={22} />}
                </View>
                <View style={s.copy}>
                  <Text weight="bold" style={s.actionText}>{action}</Text>
                  <Text accessibilityLiveRegion="polite" style={s.description}>
                    {settingsFailed ? "Open phone settings and allow location access." : hint}
                  </Text>
                </View>
                {!compact && <Icon name={current ? "refresh" : "chevron_right"} color={colors.blue} size={20} />}
              </TouchableOpacity>
              <Text accessibilityRole="header" weight="bold" style={s.section}>Choose a city</Text>
            </>}
            {results.map(option => {
              const selected = !current && option === city;
              const state = Object.hasOwn(locations, option) ? locations[option] : undefined;
              return (
                <TouchableOpacity key={option || "all"} accessibilityRole="button" accessibilityState={{ selected }}
                  accessibilityLabel={option || "All cities"} style={[s.option, selected && s.highlight]}
                  onPress={() => { Keyboard.dismiss(); choose(option); close(); }}>
                  <View style={s.marker}>
                    <Icon name={option ? "location_on" : "public"} size={20} color={selected ? colors.blue : colors.muted} filled={selected} />
                  </View>
                  <View style={s.optionBody}>
                    <Text weight={selected ? "bold" : "medium"} numberOfLines={2} style={[s.optionText, selected && s.selected]}>
                      {option || "All cities"}
                    </Text>
                    {selected ? <Icon name="check_circle" filled color={colors.blue} size={21} />
                      : !compact && state && state !== option && <Text numberOfLines={1} style={s.state}>{state}</Text>}
                  </View>
                </TouchableOpacity>
              );
            })}
            <Text style={s.note}>
              {results.length ? "City selections use the city centre to estimate distances." : "No matching city. Try another name or browse all cities."}
            </Text>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  trigger: { minHeight: 44, flexShrink: 1, justifyContent: "center" },
  pill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, minHeight: 36, borderRadius: 18, backgroundColor: colors.bg },
  smallPill: { paddingHorizontal: 6, gap: 3 },
  city: { fontSize: 13, flexShrink: 1 },
  smallCity: { fontSize: 12 },
  shade: { flex: 1, backgroundColor: "#0D1B3580", justifyContent: "flex-end", alignItems: "center" },
  sheet: {
    backgroundColor: colors.white, width: "100%", maxWidth: 620, height: "94%", maxHeight: 680,
    paddingHorizontal: 20, borderTopLeftRadius: 26, borderTopRightRadius: 26,
  },
  compact: { paddingHorizontal: 14 },
  handle: { alignSelf: "center", height: 4, width: 38, borderRadius: 4, marginVertical: 10, backgroundColor: "#D7DFEA" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  title: { fontSize: 21, letterSpacing: -0.8, flexShrink: 1 },
  close: { width: 44, height: 44, marginRight: -6, alignItems: "center", justifyContent: "center" },
  closeCircle: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center" },
  search: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 13, borderWidth: 1,
    borderColor: colors.line, backgroundColor: colors.bg, borderRadius: 15, marginBottom: 12 },
  input: { flex: 1, minHeight: 46, paddingVertical: 10, fontSize: 16, fontFamily: "medium", outlineWidth: 0, color: colors.ink },
  list: { flex: 1 },
  action: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.soft,
    paddingHorizontal: 12, paddingVertical: 14, borderRadius: 16 },
  compass: { flexShrink: 0, borderRadius: 18, width: 36, height: 36, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  actionText: { color: colors.blue, fontSize: 15 },
  description: { color: "#435D83", fontSize: 12, lineHeight: 17 },
  section: { marginTop: 20, marginBottom: 6, fontSize: 16 },
  option: { minHeight: 50, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, borderRadius: 14 },
  marker: { width: 26, alignItems: "center" },
  optionBody: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10 },
  optionText: { flex: 1, fontSize: 15 },
  state: { color: colors.muted, fontSize: 13 },
  highlight: { backgroundColor: colors.soft },
  selected: { color: colors.blue },
  note: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 12, marginHorizontal: 3 },
});
