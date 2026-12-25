import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from "react-native";
import { searchPlaces, type Place } from "./places";
import { colors, Icon, Text } from "./ui";

type Field = "city" | "area";

export function PlaceSuggestions({ field, query, city, select, keep }: {
  field: Field; query: string; city: string; select: (place: Place) => void; keep?: () => void;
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
    {!keep && !places && !failed && <ActivityIndicator style={s.spinner} color={colors.blue} />}
    {keep && <Pressable accessibilityRole="button" onPress={keep} style={s.option}>
      <Icon name="edit" size={18} color={colors.blue} />
      <Text weight="bold" numberOfLines={2} style={s.link}>Use “{query}” as entered</Text>
      {!places && !failed && <ActivityIndicator size="small" color={colors.blue} />}
    </Pressable>}
    {places?.map(place => (
      <Pressable key={place.description} accessibilityRole="button" accessibilityLabel={place.description}
        onPress={() => select(place)} style={[s.option, s.divider]}>
        <Icon name="location_on" size={20} color={colors.muted} />
        <Text weight="medium" style={s.place}>{place.description}</Text>
      </Pressable>
    ))}
    {(failed || places?.length === 0) && <Text style={s.status}>
      {failed ? keep ? "Search is unavailable. You can still use your text." : "Search is unavailable. Try again shortly."
        : keep ? "No matches. Your text is fine." : "No matches. Try a different name."}
    </Text>}
    {!!places?.length && <Pressable accessibilityRole="link"
      onPress={() => void Linking.openURL("https://www.openstreetmap.org/copyright").catch(() => {})}>
      <Text style={s.credit}>Photon · © OpenStreetMap contributors</Text>
    </Pressable>}
  </View>;
}

const s = StyleSheet.create({
  spinner: { marginVertical: 14 },
  suggestions: { borderColor: colors.line, borderRadius: 14, borderWidth: 1, paddingHorizontal: 13 },
  option: { flexDirection: "row", alignItems: "center", gap: 9, minHeight: 47, paddingVertical: 10 },
  divider: { borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth },
  link: { fontSize: 14, flex: 1, color: colors.blue },
  place: { fontSize: 14, flex: 1, lineHeight: 20 },
  status: { color: colors.muted, fontSize: 13, paddingVertical: 12 },
  credit: { color: colors.muted, fontSize: 11, textAlign: "right", paddingVertical: 8 },
});
