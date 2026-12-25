import { useState } from "react";
import { Keyboard, Pressable, StyleSheet, TextInput, View } from "react-native";
import { applyPin, pinFields, type AdLocation } from "./adPin";
import { areaCentre, cityName, type Point } from "./geo";
import { useDiscoveryLocation } from "./Location";
import type { Viewport } from "./mapTiles";
import { PinMap } from "./PinMap";
import type { Place } from "./places";
import { PlaceSuggestions } from "./PlaceSuggestions";
import { colors, Icon, Text } from "./ui";

export type { AdLocation } from "./adPin";
type Field = "city" | "area";
type Props = {
  value: AdLocation; onChange: (value: AdLocation) => void; areaLabel: string;
  store: string; meetingArea: string; onStoreChange?: (fields: { store: string; meetingArea: string }) => void;
};

export function AdLocationField({ value, onChange, areaLabel, store, meetingArea, onStoreChange }: Props) {
  const { detectedCity } = useDiscoveryLocation();
  const [focused, setFocused] = useState<Field | null>(null);
  const [editing, setEditing] = useState<Field | null>(null);
  const [map, setMap] = useState<Viewport>();
  const [cityPoint, setCityPoint] = useState<Point>();
  const [suggestion, setSuggestion] = useState<Place>();
  const [notice, setNotice] = useState("");
  const pinned = value.source === "pin";

  function done() {
    Keyboard.dismiss();
    setEditing(null);
  }

  function type(field: Field, text: string) {
    setEditing(field);
    setSuggestion(undefined);
    setNotice("");
    if (field === "city") setCityPoint(undefined);
    // Text edits invalidate search results. An explicit pin can have a custom label.
    onChange({ ...value, [field]: text, suggested: { ...value.suggested, [field]: undefined },
      ...(pinned ? {} : { point: null, source: null }) });
  }

  function selectAddress(place: Place, source: "pin" | "place", replace = false) {
    const applied = applyPin(value, { store, meetingArea }, place, source, replace);
    const proposed = pinFields(place);
    const different = (proposed.city && proposed.city !== applied.location.city)
      || (proposed.area && proposed.area !== applied.location.area)
      || (onStoreChange && proposed.store && proposed.store !== applied.store);
    setNotice(proposed.area ? "" : "Add the locality below to help people find you.");
    setSuggestion(different ? place : undefined);
    onChange(applied.location);
    onStoreChange?.({ store: applied.store, meetingArea: applied.meetingArea });
  }

  function select(field: Field, place: Place) {
    done();
    if (field === "city") {
      setCityPoint(place.point);
      onChange({ ...value, city: place.city, source: null, point: null, suggested: { ...value.suggested, city: place.city } });
    } else {
      setCityPoint(undefined);
      selectAddress(place, "place");
    }
  }

  function openMap() {
    done();
    const city = cityName(value.city) || detectedCity;
    const centre = cityPoint ?? areaCentre(city);
    const local = areaCentre(city, value.area);
    if (value.point) setMap({ centre: value.point, zoom: 17 });
    else if (local && local !== areaCentre(city)) setMap({ centre: local, zoom: 15 });
    else if (centre) setMap({ centre, zoom: 14 });
    else setMap({ centre: { lat: 22.5, lng: 79 }, zoom: 4 });
  }

  function confirm(point: Point, place: Place | null) {
    setMap(undefined);
    setCityPoint(undefined);
    if (place) selectAddress(place, "pin");
    else {
      setSuggestion(undefined);
      setNotice("Pin saved. Check the address below and fill any missing details.");
      onChange({ ...value, source: "pin", point });
    }
  }

  function input(field: Field, label: string, placeholder: string) {
    const query = value[field].trim();
    const searching = editing === field && query.length >= 2;
    return <View style={s.field}>
      <Text weight="bold" style={s.label}>{label}</Text>
      <View style={[s.box, focused === field && s.focus]}>
        <Icon name={field === "city" ? "location_city" : "search"} color={colors.muted} size={21} />
        <TextInput accessibilityLabel={label} placeholder={placeholder} placeholderTextColor={colors.muted}
          value={value[field]} onChangeText={text => type(field, text)} style={s.input} maxLength={100}
          onFocus={() => { setFocused(field); setEditing(null); }} onBlur={() => setFocused(null)}
          autoCorrect={false} autoCapitalize="words" returnKeyType="done"
          onSubmitEditing={done} />
        {!!value[field] && <Pressable accessibilityLabel={"Clear " + label.toLowerCase()} accessibilityRole="button"
          hitSlop={8} onPress={() => type(field, "")}><Icon name="cancel" size={18} color={colors.muted} /></Pressable>}
      </View>
      {searching && <PlaceSuggestions key={field + query} field={field} query={query}
        city={field === "area" ? value.city : ""} select={place => select(field, place)} keep={done} />}
    </View>;
  }

  return <View style={s.section}>
    <View style={s.field}>
      <Pressable accessibilityRole="button" accessibilityLabel={pinned ? "Move pin" : "Drop a pin"}
        onPress={openMap} style={s.mapButton}>
        <View style={s.mapIcon}><Icon name={pinned ? "location_on" : "map"} color={colors.blue} filled /></View>
        <View style={s.mapText}>
          <Text weight="bold" style={s.mapTitle}>{pinned ? "Move pin" : "Drop a pin"}</Text>
          <Text style={s.note}>{pinned && value.point ? value.point.lat.toFixed(5) + ", " + value.point.lng.toFixed(5)
            : onStoreChange ? "Find a shop and fill in the address" : "Fill in the area from the map"}</Text>
        </View>
        <Icon name="chevron_right" color={colors.blue} />
      </Pressable>
      {value.point && <View style={s.selection}>
        <Text style={[s.note, { flex: 1 }]}>{pinned ? "Editing the labels won’t move your public pin." : "Map location attached."}</Text>
        <Pressable accessibilityRole="button" onPress={() => {
          done(); setNotice(""); setSuggestion(undefined); onChange({ ...value, source: null, point: null });
        }} hitSlop={7}>
          <Text weight="bold" style={s.mapTitle}>{pinned ? "Remove pin" : "Use text only"}</Text>
        </Pressable>
      </View>}
      {!!notice && <Text accessibilityLiveRegion="polite" style={s.note}>{notice}</Text>}
      {suggestion && value.source && <Pressable accessibilityRole="button"
        onPress={() => selectAddress(suggestion, value.source || "pin", true)} style={s.replace}>
        <Text style={s.note}>We kept your text. The map found {suggestion.description}.</Text>
        <Text weight="bold" style={s.mapTitle}>Use map details</Text>
      </Pressable>}
    </View>
    {input("city", "City", "e.g. Hyderabad")}
    {input("area", areaLabel, "Search or enter a public place")}
    {map && <PinMap initial={map} city={value.city} showShops={!!onStoreChange}
      confirm={confirm} cancel={() => setMap(undefined)} />}
  </View>;
}

const s = StyleSheet.create({
  section: { gap: 17 },
  field: { gap: 6 },
  note: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  label: { fontSize: 14 },
  box: { flexDirection: "row", alignItems: "center", gap: 9, minHeight: 48, paddingHorizontal: 12, backgroundColor: colors.bg,
    borderWidth: 1, borderColor: colors.line, borderRadius: 13 },
  focus: { borderColor: colors.blue, backgroundColor: colors.white },
  input: { flex: 1, minWidth: 0, fontFamily: "medium", color: colors.ink, fontSize: 16, paddingVertical: 12, outlineWidth: 0 },
  mapButton: { flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: colors.soft, padding: 13, borderRadius: 17 },
  mapIcon: { backgroundColor: colors.white, width: 43, height: 43, alignItems: "center", justifyContent: "center", borderRadius: 14 },
  mapText: { flex: 1, gap: 2 },
  mapTitle: { color: colors.blue, fontSize: 14 },
  replace: { borderRadius: 14, padding: 12, gap: 7, backgroundColor: colors.bg },
  selection: { flexDirection: "row", gap: 12, alignItems: "center", minHeight: 44, paddingHorizontal: 2 },
});
