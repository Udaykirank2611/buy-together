import { router } from "expo-router";
import { StyleSheet, TouchableOpacity } from "react-native";
import { canEditSplit } from "./splitEdit";
import { colors, Icon, Text } from "./ui";

export function EditSplitLink({ offer, owner, disabled }: {
  offer: Parameters<typeof canEditSplit>[0]; owner: boolean; disabled?: boolean;
}) {
  if (!canEditSplit(offer, owner)) return null;
  return (
    <TouchableOpacity accessibilityRole="button" style={s.link} disabled={disabled}
      onPress={() => router.push({ pathname: "/edit-split", params: { id: offer.id } })}>
      <Icon name="edit" size={17} color={colors.blue} />
      <Text weight="bold" style={s.label}>Edit offer</Text>
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  link: { flexDirection: "row", alignItems: "center", justifyContent: "center", alignSelf: "flex-start",
    minHeight: 44, gap: 6, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.soft },
  label: { color: colors.blue, fontSize: 14 },
});
