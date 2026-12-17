import { useRef, useState } from "react";
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DateField } from "@/components/native/DateField";
import { supabase } from "@/integrations/supabase/client";
import type { Listing } from "./listings";
import { roomAction } from "./RoomRequests";
import { needsPhone, normalizePhone, useSession } from "./session";
import { colors, Icon, money, Text } from "./ui";

const occupations = ["Working professional", "Student", "Other", "Prefer not to say"];

function dateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return [date.getFullYear(), month, day].join("-");
}

export function ListingAction({ item, leave, cancel, complete }: {
  item: Listing;
  leave: boolean;
  cancel: () => void;
  complete: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { profile } = useSession();
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [quantity, setQuantity] = useState("1");
  const pieces = Number(quantity);
  const [moveIn, setMoveIn] = useState(() => {
    if (item.type === "room" && item.availableFrom > dateKey(new Date())) {
      return new Date(item.availableFrom + "T12:00:00");
    }
    return new Date();
  });
  const [duration, setDuration] = useState("");
  const [occupation, setOccupation] = useState("Prefer not to say");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const vehicle = item.type === "group" && needsPhone([item.category]);
  const remaining = item.type === "offer" ? item.pieces - item.piecesClaimed : 0;
  const validQuantity = pieces >= 1 && pieces <= remaining;
  const leaveText = item.type === "offer" ? "Release reservation" : "Leave group";
  const title = leave ? leaveText + "?" : item.type === "room" ? "Request to connect"
    : item.type === "offer" ? "Choose your share" : vehicle ? "Confirm your interest" : "Join this group?";
  const button = leave ? leaveText : item.type === "room" ? "Send request"
    : item.type === "offer" && validQuantity ? "Reserve for " + money(item.piecePrice * pieces)
    : item.type === "offer" || vehicle ? "Confirm interest" : "Join group";

  async function submit() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      if (item.type === "room") {
        if (dateKey(moveIn) < dateKey(new Date())) throw new Error("Choose today or a later move-in date.");
        if (!/^\d{1,3}$/.test(duration) || Number(duration) < 1 || Number(duration) > 120) {
          throw new Error("Choose a stay between 1 and 120 months.");
        }
        await roomAction("interest", { id: item.id, moveIn: dateKey(moveIn), duration, occupation, message: message.trim() });
      } else {
        const payload: Record<string, string | number> = { kind: item.type, id: item.id };
        if (!leave && vehicle) {
          payload.phone = normalizePhone(phone);
          if (!payload.phone) throw new Error("Enter a 10-digit Indian number or include your country code.");
        }
        if (!leave && item.type === "offer") {
          if (!validQuantity) throw new Error("Choose from the remaining pieces.");
          payload.pieces = pieces;
        }
        const result = await supabase.rpc("market_action", { action: leave ? "leave" : "join", payload });
        if (result.error) throw new Error(result.error.message);
      }
      complete();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Couldn’t save your request. Try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function close() {
    if (!lock.current) cancel();
  }

  return (
    <Modal animationType="slide" transparent onRequestClose={close} visible>
      <KeyboardAvoidingView style={[s.overlay, { paddingTop: insets.top + 16 }]}
        behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Cancel" />
        <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={s.row}>
            <Text weight="heading" style={s.title}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" style={s.iconButton} onPress={close}>
              <Icon name="close" color={colors.ink} size={21} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.form}>
            <Text weight="bold" style={s.name}>{item.title}</Text>
            {leave ? (
              <Text style={s.body}>{item.type === "offer"
                ? "Your pieces will become available to other buyers. You’ll leave the discussion."
                : "You’ll give up your place and leave the group discussion."}</Text>
            ) : item.type === "room" ? (
              <>
                <DateField label="Move-in date" value={moveIn} onChange={setMoveIn} />
                <Text weight="bold">Stay length in months</Text>
                <TextInput accessibilityLabel="Stay length in months" value={duration} onChangeText={setDuration}
                  keyboardType="number-pad" maxLength={3} placeholder="e.g. 6" placeholderTextColor={colors.muted} style={s.input} />
                <Text weight="bold">Occupation</Text>
                <View style={s.choices}>
                  {occupations.map((value) => (
                    <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: occupation === value }}
                      onPress={() => setOccupation(value)} style={[s.choice, occupation === value && s.selected]}>
                      <Text weight="medium" style={{ color: occupation === value ? colors.blue : colors.muted }}>{value}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text weight="bold">Introduction or question (optional)</Text>
                <TextInput accessibilityLabel="Message to the poster" value={message} onChangeText={setMessage} multiline
                  maxLength={1000} placeholder="Tell the poster about yourself or ask about a visit"
                  placeholderTextColor={colors.muted} style={[s.input, s.message]} />
                <Text style={s.body}>Private chat opens when the poster accepts your request.</Text>
              </>
            ) : item.type === "offer" ? (
              <>
                <Text style={s.body}>{money(item.piecePrice)} each · {remaining} available</Text>
                <View style={s.quantity}>
                  <Pressable accessibilityRole="button" accessibilityLabel="Remove one piece" disabled={pieces <= 1}
                    style={s.counter} onPress={() => setQuantity(String(Math.max(1, pieces - 1)))}>
                    <Icon name="remove" color={pieces <= 1 ? colors.muted : colors.blue} size={22} />
                  </Pressable>
                  <TextInput accessibilityLabel="Number of pieces" value={quantity} selectTextOnFocus
                    keyboardType="number-pad" maxLength={4} style={s.total}
                    onChangeText={(text) => setQuantity(text.replace(/\D/g, ""))} />
                  <Pressable accessibilityRole="button" accessibilityLabel="Add one piece" disabled={pieces >= remaining}
                    style={s.counter} onPress={() => setQuantity(String(Math.min(remaining, pieces + 1)))}>
                    <Icon name="add" color={pieces >= remaining ? colors.muted : colors.blue} size={22} />
                  </Pressable>
                </View>
                <Text style={s.body}>Coordinate pickup and payment directly with the seller in chat.</Text>
              </>
            ) : vehicle ? (
              <>
                <Text weight="bold">Phone number</Text>
                <TextInput accessibilityLabel="Phone number" autoComplete="tel" keyboardType="phone-pad"
                  value={phone} onChangeText={setPhone} placeholder="e.g. +91 98765 43210"
                  maxLength={32} style={s.input} placeholderTextColor={colors.muted} />
                <Text style={s.body}>Marketplace administrators can use this number to contact you about this group.</Text>
              </>
            ) : (
              <Text style={s.body}>Joining reserves your place in the group and gives you access to the buyer discussion.</Text>
            )}
          </ScrollView>
          {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
          <Pressable accessibilityRole="button" accessibilityLabel={button} disabled={busy}
            style={[s.submit, leave && { backgroundColor: colors.red }]} onPress={() => void submit()}>
            {busy ? <ActivityIndicator color={colors.white} /> : <Text weight="bold" style={s.submitText}>{button}</Text>}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(5,18,42,0.46)" },
  sheet: { flexShrink: 1, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: colors.white, padding: 20 },
  title: { fontSize: 21, color: colors.ink, flex: 1 },
  row: { flexDirection: "row", gap: 12, alignItems: "center" },
  iconButton: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: colors.soft },
  form: { gap: 12, paddingTop: 8, paddingBottom: 20 },
  name: { color: colors.blue, fontSize: 16 },
  body: { color: colors.muted, fontSize: 14, lineHeight: 22 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: { paddingHorizontal: 13, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.line },
  selected: { backgroundColor: colors.soft, borderColor: colors.blue },
  input: { borderWidth: 1, borderRadius: 14, borderColor: colors.line, color: colors.ink, fontSize: 16, paddingHorizontal: 14, paddingVertical: 12 },
  message: { minHeight: 88, textAlignVertical: "top" },
  quantity: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 12, borderRadius: 18, backgroundColor: colors.soft },
  counter: { backgroundColor: colors.white, borderRadius: 14, height: 48, width: 48, alignItems: "center", justifyContent: "center" },
  total: { fontFamily: "heading", fontSize: 20, color: colors.ink, flex: 1, textAlign: "center", minHeight: 48 },
  error: { color: colors.red, marginBottom: 12, lineHeight: 20 },
  submit: { backgroundColor: colors.blue, paddingHorizontal: 16, borderRadius: 16, minHeight: 54, alignItems: "center", justifyContent: "center" },
  submitText: { color: colors.white, fontSize: 16 },
});
