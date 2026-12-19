import { useEffect, useState } from "react";
import { ActivityIndicator, Keyboard, Linking, Pressable, StyleSheet, TextInput, View } from "react-native";
import { areaCentre, cityName, type Point } from "./geo";
import { useDiscoveryLocation } from "./Location";
import type { Viewport } from "./mapTiles";
import { PinMap } from "./PinMap";
import { searchPlaces, type Place } from "./places";
import { colors, Icon, Text } from "./ui";

export type AdLocation = { city: string; area: string; point: Point | null; source: "pin" | "place" | null };
type Field = "city" | "area";
type Props = { value: AdLocation; onChange: (value: AdLocation) => void };

function Suggestions({ field, query, city, select, keep }: {
  field: Field; query: string; city: string; select: (place: Place) => void; keep: () => void;
}) {
  const [places, setPlaces] = useState<Place[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const results = await searchPlaces(query, city, controller.signal, field);
        if (!controller.signal.aborted) setPlaces(results.slice(0, 4));
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        clearTimeout(timeout);
      }
    }, 500);
    const timeout = setTimeout(() => {
      controller.abort();
      setFailed(true);
    }, 6500);
    return () => { clearTimeout(timer); clearTimeout(timeout); controller.abort(); };
  }, [field, query, city]);

  return <View style={s.suggestions}>
    <Pressable accessibilityRole="button" onPress={keep} style={s.option}>
      <Icon name="edit" size={18} color={colors.blue} />
      <Text weight="bold" numberOfLines={2} style={s.link}>Use “{query}” as entered</Text>
      {!places && !failed && <ActivityIndicator size="small" color={colors.blue} />}
    </Pressable>
    {places?.map(place => (
      <Pressable key={place.description} accessibilityRole="button" accessibilityLabel={place.description}
        onPress={() => select(place)} style={[s.option, s.divider]}>
        <Icon name="location_on" size={20} color={colors.muted} />
        <Text weight="medium" style={s.place}>{place.description}</Text>
      </Pressable>
    ))}
    {(failed || places?.length === 0) && <Text style={s.status}>
      {failed ? "Search is unavailable. You can still use your text." : "No matches. Your text is fine."}
    </Text>}
    {!!places?.length && <Pressable accessibilityRole="link"
      onPress={() => void Linking.openURL("https://www.openstreetmap.org/copyright").catch(() => {})}>
      <Text style={s.credit}>Photon · © OpenStreetMap contributors</Text>
    </Pressable>}
  </View>;
}

export function AdLocationField({ value, onChange }: Props) {
  const { current, origin } = useDiscoveryLocation();
  const [focused, setFocused] = useState<Field | null>(null);
  const [editing, setEditing] = useState<Field | null>(null);
  const [map, setMap] = useState<Viewport>();
  const [cityPoint, setCityPoint] = useState<Point>();
  const pinned = value.source === "pin";

  function done() {
    Keyboard.dismiss();
    setEditing(null);
  }

  function type(field: Field, text: string) {
    setEditing(field);
    if (field === "city") setCityPoint(undefined);
    // Text edits invalidate search results. An explicit pin can have a custom label.
    onChange({ ...value, [field]: text, ...(pinned ? {} : { point: null, source: null }) });
  }

  function select(field: Field, place: Place) {
    done();
    if (field === "city") {
      setCityPoint(place.point);
      onChange({ ...value, city: place.city, source: null, point: null });
    } else {
      setCityPoint(undefined);
      onChange({ city: place.city, area: place.area, source: "place", point: place.point });
    }
  }

  function openMap() {
    done();
    const city = cityName(value.city);
    const centre = cityPoint ?? areaCentre(city);
    const local = areaCentre(city, value.area);
    if (value.point) setMap({ centre: value.point, zoom: 16 });
    else if (local && local !== areaCentre(city)) setMap({ centre: local, zoom: 15 });
    else if (centre) setMap({ centre, zoom: 12 });
    else setMap({ centre: { lat: 22.5, lng: 79 }, zoom: 4 });
  }

  function confirm(point: Point, place: Place | null) {
    setMap(undefined);
    setCityPoint(undefined);
    onChange({
      city: place?.city || value.city, area: place?.area || value.area,
      source: "pin", point,
    });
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
      {searching && <Suggestions key={field + query} field={field} query={query}
        city={field === "area" ? value.city : ""} select={place => select(field, place)} keep={done} />}
    </View>;
  }

  return <View style={s.section}>
    <View style={s.field}>
      <Text weight="heading" style={s.title}>Where should buyers meet?</Text>
      <Text style={s.note}>Choose a suggestion or type your own public meeting place.</Text>
    </View>
    {input("city", "City", "e.g. Hyderabad")}
    {input("area", "Area or landmark", "Search a neighbourhood, store or stop")}
    <View style={s.field}>
      <Pressable accessibilityRole="button" accessibilityLabel={pinned ? "Move pin" : "Drop a pin"}
        onPress={openMap} style={s.mapButton}>
        <View style={s.mapIcon}><Icon name={pinned ? "location_on" : "map"} color={colors.blue} filled /></View>
        <View style={s.mapText}>
          <Text weight="bold" style={s.mapTitle}>{pinned ? "Move pin" : "Drop a pin"}</Text>
          <Text style={s.note}>{pinned && value.point ? value.point.lat.toFixed(5) + ", " + value.point.lng.toFixed(5)
            : "Optional · Mark the exact spot"}</Text>
        </View>
        <Icon name="chevron_right" color={colors.blue} />
      </Pressable>
      {value.point && <View style={s.selection}>
        <Text style={[s.note, { flex: 1 }]}>{pinned ? "Editing the labels won’t move your public pin." : "Map location attached."}</Text>
        <Pressable accessibilityRole="button" onPress={() => {
          done(); onChange({ ...value, source: null, point: null });
        }} hitSlop={7}>
          <Text weight="bold" style={s.mapTitle}>{pinned ? "Remove pin" : "Use text only"}</Text>
        </Pressable>
      </View>}
    </View>
    {map && <PinMap initial={map} current={current ? origin?.position : undefined}
      label={value.point ? [value.area, value.city].filter(Boolean).join(", ") : ""}
      confirm={confirm} cancel={() => setMap(undefined)} />}
  </View>;
}

const s = StyleSheet.create({
  section: { gap: 17 },
  field: { gap: 6 },
  title: { fontSize: 19, letterSpacing: -0.6 },
  note: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  label: { fontSize: 14 },
  box: { flexDirection: "row", alignItems: "center", gap: 9, minHeight: 48, paddingHorizontal: 12, backgroundColor: colors.bg,
    borderWidth: 1, borderColor: colors.line, borderRadius: 13 },
  focus: { borderColor: colors.blue, backgroundColor: colors.white },
  input: { flex: 1, minWidth: 0, fontFamily: "medium", color: colors.ink, fontSize: 15, paddingVertical: 12, outlineWidth: 0 },
  suggestions: { borderColor: colors.line, borderRadius: 14, borderWidth: 1, paddingHorizontal: 13 },
  option: { flexDirection: "row", alignItems: "center", gap: 9, minHeight: 47, paddingVertical: 10 },
  divider: { borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth },
  link: { fontSize: 14, flex: 1, color: colors.blue },
  place: { fontSize: 14, flex: 1, lineHeight: 20 },
  status: { color: colors.muted, fontSize: 13, paddingBottom: 12 },
  credit: { color: colors.muted, fontSize: 11, textAlign: "right", paddingVertical: 8 },
  mapButton: { flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: colors.soft, padding: 13, borderRadius: 17 },
  mapIcon: { backgroundColor: colors.white, width: 43, height: 43, alignItems: "center", justifyContent: "center", borderRadius: 14 },
  mapText: { flex: 1, gap: 2 },
  mapTitle: { color: colors.blue, fontSize: 14 },
  selection: { flexDirection: "row", gap: 12, alignItems: "center", minHeight: 44, paddingHorizontal: 2 },
});
