import { useRef, useState } from "react";
import { ActivityIndicator, Modal, ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import { deleteSplit } from "./splits";
import { useMarket } from "./Market";
import { colors, Icon, Text } from "./ui";

export function DeleteSplit({ id, title, disabled, onDeleted }: {
  id: string; title: string; disabled: boolean; onDeleted: () => void;
}) {
  const { refresh } = useMarket();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);

  function close() {
    if (!sending.current) setOpen(false);
  }

  async function remove() {
    if (sending.current || disabled) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      await deleteSplit(id);
      setOpen(false);
      onDeleted();
      void refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Couldn’t delete this offer. Try again.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return <>
    <TouchableOpacity accessibilityRole="button" disabled={disabled || busy} style={s.trigger}
      onPress={() => { setError(""); setOpen(true); }}>
      <Icon name="delete" color={colors.red} size={20} />
      <Text weight="bold" style={s.red}>Delete split offer</Text>
    </TouchableOpacity>
    <Modal visible={open} animationType="fade" onRequestClose={close} transparent>
      <View style={s.shade}>
        <View style={s.dialog} accessibilityViewIsModal>
          <ScrollView contentContainerStyle={s.content}>
            <Text accessibilityRole="header" weight="heading" style={s.heading}>Delete this offer?</Text>
            <Text weight="bold">{title}</Text>
            <Text style={s.body}>This removes the ad and cancels all reservations. Existing chats will stay. You can’t undo this.</Text>
            {!!error && <Text accessibilityRole="alert" style={s.red}>{error}</Text>}
            <View style={s.row}>
              <TouchableOpacity accessibilityRole="button" style={s.button} disabled={busy} onPress={close}>
                <Text weight="bold">Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" style={[s.button, s.delete]} disabled={disabled || busy} onPress={() => void remove()}>
                {busy ? <ActivityIndicator color={colors.white} /> : <Text weight="bold" style={s.white}>Delete offer</Text>}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  </>;
}

const s = StyleSheet.create({
  trigger: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 46 },
  red: { color: colors.red },
  shade: { flex: 1, backgroundColor: "rgba(5,18,42,0.5)", padding: 18, justifyContent: "center", alignItems: "center" },
  dialog: { backgroundColor: colors.white, borderRadius: 22, width: "100%", maxWidth: 400, maxHeight: "90%", overflow: "hidden" },
  content: { padding: 20, gap: 14 },
  heading: { fontSize: 21 },
  body: { color: colors.muted, lineHeight: 21 },
  row: { flexDirection: "row", gap: 10, flexWrap: "wrap" },
  button: { flexGrow: 1, backgroundColor: colors.soft, borderRadius: 14, paddingHorizontal: 12, minHeight: 48, alignItems: "center", justifyContent: "center" },
  delete: { backgroundColor: colors.red },
  white: { color: colors.white },
});
