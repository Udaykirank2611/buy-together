import { useState } from "react";
import {
  Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet,
  TextInput, TouchableOpacity, View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { vehicleType } from "./features";
import { emptyFilters, fields, normalized, selectOffers, uniqueChoices, type Field, type Filters, type OfferValues } from "./offerFacets";
import { useKeyboardInset } from "./useKeyboardInset";
import { colors, Icon, Text } from "./ui";

const labels = { category: "Interests", store: "Shops", brand: "Brands" };
type Props = {
  counting: boolean;
  offers: OfferValues[];
  interests: string[];
  value: Filters;
  onChange: (next: Filters) => void;
};

export function OfferFilters(props: Props) {
  const { value, onChange } = props;
  const [editing, setEditing] = useState<Field>();
  const active = fields.filter(field => value[field].length);
  return (
    <View style={s.filters}>
      <View style={s.row}>
        {fields.map(field => {
          const selected = !!value[field].length;
          return (
            <TouchableOpacity key={field} accessibilityRole="button" accessibilityLabel={"Filter by " + labels[field].toLowerCase()}
              accessibilityState={{ selected }} onPress={() => { Keyboard.dismiss(); setEditing(field); }}
              style={[s.pill, field === "category" && s.interests, selected && s.selected]}>
              <Text weight="bold" maxFontSizeMultiplier={1.15} numberOfLines={1} adjustsFontSizeToFit
                style={[s.label, selected && s.blue]}>{labels[field]}</Text>
              <Icon name="expand_more" color={selected ? colors.blue : colors.muted} size={17} />
            </TouchableOpacity>
          );
        })}
      </View>
      {active.length > 0 && (
        <View style={s.row}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row} style={s.flex}>
            {active.flatMap(field => value[field].map(option => (
              <TouchableOpacity key={field + option} style={s.chip} accessibilityRole="button"
                accessibilityLabel={"Remove " + option} onPress={() => onChange({ ...value, [field]: value[field].filter(v => v !== option) })}>
                <Text weight="medium" numberOfLines={1} style={[s.label, s.blue]}>{option}</Text>
                <Icon name="close" color={colors.blue} size={15} />
              </TouchableOpacity>
            )))}
          </ScrollView>
          <TouchableOpacity accessibilityRole="button" style={s.clear} onPress={() => onChange(emptyFilters)}>
            <Text weight="bold" style={[s.label, s.blue]}>Clear all</Text>
          </TouchableOpacity>
        </View>
      )}
      {editing && <FilterSheet {...props} field={editing} close={() => setEditing(undefined)} />}
    </View>
  );
}

function FilterSheet({ field, value, offers, interests, onChange, close, counting }: Props & { field: Field; close: () => void }) {
  const [draft, setDraft] = useState(value[field]);
  const [query, setQuery] = useState("");
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const mine = field === "category" ? uniqueChoices(interests.filter(item => !vehicleType(item))) : [];
  const all = uniqueChoices([...draft, ...offers.map(offer => offer[field]), ...mine]);
  const options = all.filter(option => normalized(option).includes(normalized(query)));
  const selected = new Set(draft.map(normalized));
  const personal = mine.length > 0 && mine.length === selected.size && mine.every(item => selected.has(normalized(item)));
  const next = { ...value, [field]: draft };
  const count = selectOffers(offers, next).length;
  const title = labels[field];

  function dismiss() {
    Keyboard.dismiss();
    close();
  }
  return (
    <Modal animationType="fade" transparent visible onRequestClose={dismiss} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={[s.overlay, { paddingTop: insets.top + 10 }, !!keyboard && { paddingBottom: keyboard }]}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={dismiss} />
        <View accessibilityViewIsModal style={[s.panel, { paddingBottom: insets.bottom + 12 }]}>
          <View style={s.handle} />
          <View style={s.row}>
            <Text weight="heading" accessibilityRole="header" style={[s.flex, s.headline]}>{title}</Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close filters" onPress={dismiss} style={s.close}>
              <Icon name="close" size={20} />
            </TouchableOpacity>
          </View>
          {all.length > 5 && <View style={[s.row, s.search]}>
            <Icon name="search" color={colors.muted} size={20} />
            <TextInput style={s.input} value={query} onChangeText={setQuery} autoCorrect={false}
              placeholder={"Search " + title.toLowerCase()} accessibilityLabel={"Search " + title.toLowerCase()}
              placeholderTextColor={colors.muted} returnKeyType="search" onSubmitEditing={Keyboard.dismiss} />
          </View>}
          <ScrollView style={s.list} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
            {mine.length > 0 && !query && (
              <TouchableOpacity accessibilityRole="checkbox" accessibilityState={{ checked: personal }}
                accessibilityLabel="My interests" style={[s.row, s.mine]} onPress={() => setDraft(personal ? [] : mine)}>
                <Icon name="favorite" color={colors.blue} filled={personal} size={20} />
                <View style={s.flex}>
                  <Text weight="bold" style={s.blue}>My interests</Text>
                  <Text numberOfLines={2} style={s.hint}>{mine.join(" · ")}</Text>
                </View>
                <Icon name={personal ? "check_box" : "check_box_outline_blank"} filled={personal} color={colors.blue} />
              </TouchableOpacity>
            )}
            {!options.length && <Text style={s.empty}>
              {query ? "No matches. Try another search." : "No " + title.toLowerCase() + " in these offers."}
            </Text>}
            {options.map(item => {
              const checked = selected.has(normalized(item));
              return (
                <TouchableOpacity key={item} accessibilityRole="checkbox" accessibilityState={{ checked }} accessibilityLabel={item}
                  style={[s.row, s.option]} onPress={() => setDraft(checked ? draft.filter(d => normalized(d) !== normalized(item)) : [...draft, item])}>
                  <Text weight={checked ? "bold" : "medium"} style={[s.flex, s.name, checked && s.blue]}>{item}</Text>
                  <Icon name={checked ? "check_box" : "check_box_outline_blank"} filled={checked} color={checked ? colors.blue : colors.muted} />
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          <View style={[s.row, s.footer]}>
            <TouchableOpacity accessibilityRole="button" style={s.reset} onPress={() => { setDraft([]); setQuery(""); }}>
              <Text weight="bold">Reset</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" style={[s.flex, s.apply]} onPress={() => { onChange(next); dismiss(); }}>
              <Text weight="bold" style={s.applyText}>Show {counting ? "…" : count} {!counting && count === 1 ? "offer" : "offers"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  filters: { marginHorizontal: 18, marginTop: 10, gap: 7 },
  row: { flexDirection: "row", alignItems: "center", gap: 7 },
  flex: { flex: 1, minWidth: 0 },
  pill: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3, minHeight: 40,
    paddingHorizontal: 6, borderRadius: 13, borderWidth: 1, borderColor: colors.line },
  interests: { flex: 1.25 },
  selected: { backgroundColor: colors.soft, borderColor: "#AAC1FF" },
  label: { fontSize: 13, flexShrink: 1 },
  blue: { color: colors.blue },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.soft, maxWidth: 200,
    paddingHorizontal: 10, minHeight: 34, borderRadius: 18 },
  clear: { minHeight: 40, justifyContent: "center", paddingHorizontal: 4 },
  overlay: { flex: 1, justifyContent: "flex-end", alignItems: "center", backgroundColor: "#0D1B3580" },
  panel: { width: "100%", maxWidth: 620, maxHeight: "95%", backgroundColor: colors.white, paddingHorizontal: 20,
    borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  handle: { alignSelf: "center", height: 4, width: 38, borderRadius: 4, marginVertical: 10, backgroundColor: "#D7DFEA" },
  headline: { fontSize: 21, letterSpacing: -0.8 },
  close: { backgroundColor: colors.bg, width: 38, height: 38, alignItems: "center", justifyContent: "center", borderRadius: 19 },
  search: { paddingHorizontal: 12, marginTop: 12, backgroundColor: colors.bg, borderRadius: 14 },
  input: { flex: 1, paddingVertical: 10, color: colors.ink, fontFamily: "medium", minHeight: 46, fontSize: 16 },
  list: { flexGrow: 0, flexShrink: 1, minHeight: 0, marginTop: 10, maxHeight: 450 },
  mine: { backgroundColor: colors.soft, paddingHorizontal: 10, paddingVertical: 13, borderRadius: 14, gap: 10 },
  hint: { fontSize: 12, lineHeight: 17, color: colors.muted, marginTop: 2 },
  option: { paddingHorizontal: 10, paddingVertical: 10, minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  name: { fontSize: 15 },
  empty: { fontSize: 15, color: colors.muted, paddingVertical: 25, textAlign: "center" },
  footer: { paddingTop: 12, gap: 10, backgroundColor: colors.white },
  reset: { borderWidth: 1, borderColor: colors.line, paddingHorizontal: 23, minHeight: 48, borderRadius: 15, justifyContent: "center" },
  apply: { backgroundColor: colors.blue, alignItems: "center", minHeight: 48, justifyContent: "center", borderRadius: 15 },
  applyText: { color: colors.white, fontSize: 15 },
});
