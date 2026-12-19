import { useRef, useState } from "react";
import {
  ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, TextInput, View, type TextInputProps,
} from "react-native";
import { DateField } from "@/components/native/DateField";
import { supabase } from "@/integrations/supabase/client";
import { AdLocationField, type AdLocation } from "./AdLocationField";
import { adDetails, adPlace, newDraft, offerTypes, type AdKind } from "./adPayload";
import { vehicleType } from "./features";
import { useDiscoveryLocation } from "./Location";
import { useMarket } from "./Market";
import { back } from "./navigation";
import { interests, useSession } from "./session";
import { colors, Empty, Icon, money, Text } from "./ui";

const categories = interests.filter(category => !vehicleType(category));

function Field({ label, price, ...props }: TextInputProps & { label: string; price?: boolean }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={s.field}>
      <Text weight="bold" style={s.label}>{label}</Text>
      <View style={[s.box, focused && s.focus]}>
        {price && <Text weight="bold" style={s.rupee}>₹</Text>}
        <TextInput accessibilityLabel={label} placeholderTextColor={colors.muted} selectionColor={colors.blue}
          maxLength={price ? 16 : 180} keyboardType={price ? "decimal-pad" : "default"}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          style={[s.input, props.multiline && s.multiline]} {...props} />
      </View>
    </View>
  );
}

function Select({ label, options, value, onChange }: {
  label: string; options: string[]; value: string; onChange: (choice: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const title = value || "Choose category";
  return (
    <View style={s.field}>
      <Text weight="bold" style={s.label}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded: open }}
        style={[s.box, open && s.focus]} onPress={() => { Keyboard.dismiss(); setOpen(!open); }}>
        <Text weight="medium" style={[s.choice, !value && s.muted]}>{title}</Text>
        <Icon name={open ? "expand_less" : "expand_more"} color={colors.muted} size={19} />
      </Pressable>
      {open && (
        <View style={s.options}>
          {options.map(option => (
            <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: option === value }}
              onPress={() => { onChange(option); setOpen(false); }} style={s.option}>
              <Text weight="medium" style={[s.choice, option === value && s.blue]}>{option}</Text>
              {option === value && <Icon name="check" color={colors.blue} size={19} />}
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

export function PostAd({ kind }: { kind: AdKind }) {
  const { profile } = useSession();
  const { city } = useDiscoveryLocation();
  const { refresh } = useMarket();
  const [draft, setDraft] = useState(() => newDraft(kind));
  const [location, setLocation] = useState<AdLocation>({
    city: city || profile?.city || "", area: "", point: null, source: null,
  });
  const [locating, setLocating] = useState(false);
  const [posted, setPosted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const offer = kind === "offer";
  const action = locating ? (offer ? "Post split offer" : "Post group buy") : "Choose location";

  function edit(change: Partial<typeof draft>) {
    setDraft(previous => ({ ...previous, ...change }));
    setError("");
  }

  function previous() {
    if (submitting.current) return;
    Keyboard.dismiss();
    if (!locating) return back();
    setLocating(false);
    setError("");
  }

  async function proceed() {
    if (submitting.current) return;
    Keyboard.dismiss();
    setError("");
    try {
      const details = adDetails(kind, draft, categories);
      if (!locating) {
        setLocating(true);
        return;
      }
      const payload = { ...details, ...adPlace(location) };
      submitting.current = true;
      setBusy(true);
      const result = await supabase.rpc("market_action", { action: offer ? "create_offer" : "create_group", payload });
      if (result.error) {
        if (result.error.code === "P0001") throw new Error(result.error.message);
        throw new Error("Couldn’t post your ad. Check your connection and try again.");
      }
      setPosted(true);
      void refresh().catch(() => {});
    } catch (cause) {
      submitting.current = false;
      setBusy(false);
      setError(cause instanceof Error ? cause.message : "Couldn’t post your ad. Try again.");
    }
  }

  if (posted) return <Empty icon="check_circle" title="Your ad is live"
    message={draft.title.trim() + " is now listed in " + location.area.trim() + ", " + location.city.trim() + "."}
    action="Done" onPress={back} />;

  return (
    <KeyboardAvoidingView style={s.page} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={s.header}>
        <Pressable accessibilityLabel="Go back" accessibilityRole="button" disabled={busy} onPress={previous} style={s.back}>
          <Icon name="arrow_back" size={21} />
        </Pressable>
        <Text weight="heading" style={s.title}>{offer ? "New split offer" : "New group buy"}</Text>
        <Text weight="bold" style={s.step}>{locating ? "2" : "1"} of 2</Text>
      </View>
      <View style={s.track}><View style={[s.progress, !locating && { width: "50%" }]} /></View>
      <ScrollView key={locating ? "location" : "details"} keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.form} keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
        {locating ? (
          <View pointerEvents={busy ? "none" : "auto"} style={s.formSection}>
            <View style={s.summary}>
              <Icon name={offer ? "local_offer" : "group"} color={colors.blue} filled />
              <View style={s.flex}>
                <Text weight="bold" numberOfLines={1} style={s.summaryTitle}>{draft.title.trim()}</Text>
                <Text weight="medium" style={s.muted}>{offer ? money(Number(draft.split)) + " per piece"
                  : money(Number(draft.budget)) + " per buyer"} · {draft.category}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Edit details" onPress={previous} style={s.edit}>
                <Icon name="edit" color={colors.blue} size={20} />
              </Pressable>
            </View>
            <AdLocationField value={location} onChange={next => { setLocation(next); setError(""); }} />
          </View>
        ) : (
          <>
            <Field label="Product name" placeholder={offer ? "e.g. Cotton T-shirts" : "e.g. Wireless headphones"}
              value={draft.title} onChangeText={title => edit({ title })} />
            <Select label="Category" options={categories} value={draft.category} onChange={category => edit({ category })} />
            <Field label="Description" placeholder={offer ? "What’s included in the deal?" : "What would you like to buy together?"}
              multiline maxLength={2000} value={draft.description} onChangeText={description => edit({ description })} />
            {offer ? (
              <>
                <Field label="Store name" value={draft.store} onChangeText={store => edit({ store })} placeholder="Shop or website" />
                <Select label="Offer type" options={offerTypes} value={draft.offerType} onChange={offerType => edit({ offerType })} />
                <View style={s.row}>
                  <Field price label="Original price" value={draft.original} placeholder="Per piece" onChangeText={original => edit({ original })} />
                  <Field price label="Split price" value={draft.split} placeholder="Per piece" onChangeText={split => edit({ split })} />
                </View>
                <View style={s.row}>
                  <Field label="Total pieces" value={draft.quantity} keyboardType="number-pad" maxLength={4}
                    selectTextOnFocus onChangeText={quantity => edit({ quantity })} />
                  <Field label="My pieces" value={draft.owner} keyboardType="number-pad" maxLength={4}
                    selectTextOnFocus onChangeText={owner => edit({ owner })} />
                </View>
              </>
            ) : (
              <>
                <View style={s.row}>
                  <Field price label="Budget per buyer" value={draft.budget} placeholder="0" onChangeText={budget => edit({ budget })} />
                  <Field price label="Target discount" value={draft.discount} selectTextOnFocus onChangeText={discount => edit({ discount })} />
                </View>
                <Field label="Target buyers" value={draft.buyers} keyboardType="number-pad" maxLength={4}
                  selectTextOnFocus onChangeText={buyers => edit({ buyers })} />
              </>
            )}
            <DateField label={offer ? "Offer expiry" : "Purchase date"} value={draft.date} onChange={date => edit({ date })} />
          </>
        )}
      </ScrollView>
      <View style={s.footer}>
        {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
        <Pressable accessibilityRole="button" accessibilityLabel={action} accessibilityState={{ busy, disabled: busy }}
          onPress={proceed} disabled={busy} style={({ pressed }) => [s.button, pressed && { opacity: 0.85 }]}>
          {busy ? <ActivityIndicator color={colors.white} /> : (
            <>
              <Text weight="bold" style={s.buttonText}>{action}</Text>
              <Icon name={locating ? "check" : "arrow_forward"} color={colors.white} size={20} />
            </>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, maxWidth: 680, width: "100%", alignSelf: "center" },
  flex: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingVertical: 12 },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 22, backgroundColor: colors.soft },
  title: { flex: 1, fontSize: 20, letterSpacing: -0.6 },
  step: { color: colors.blue, fontSize: 13 },
  track: { backgroundColor: colors.soft, height: 3 },
  progress: { height: 3, backgroundColor: colors.blue },
  form: { padding: 18, gap: 15 },
  formSection: { gap: 20 },
  row: { flexDirection: "row", gap: 12, alignItems: "flex-end" },
  field: { flexGrow: 1, flexBasis: "auto", flexShrink: 1, gap: 6, minWidth: 0 },
  label: { color: colors.ink, fontSize: 14 },
  box: { borderWidth: 1, borderColor: colors.line, borderRadius: 13, backgroundColor: colors.bg,
    minHeight: 48, flexDirection: "row", alignItems: "center", paddingHorizontal: 13, gap: 6 },
  focus: { backgroundColor: colors.white, borderColor: colors.blue },
  input: { flex: 1, minWidth: 0, fontFamily: "medium", fontSize: 15, color: colors.ink, minHeight: 46, paddingVertical: 11, outlineWidth: 0 },
  multiline: { minHeight: 74, textAlignVertical: "top" },
  rupee: { color: colors.muted, fontSize: 16 },
  choice: { flex: 1, fontSize: 15, paddingVertical: 10 },
  options: { borderRadius: 13, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12 },
  option: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 },
  muted: { color: colors.muted, fontSize: 13 },
  blue: { color: colors.blue },
  summary: { flexDirection: "row", alignItems: "center", backgroundColor: colors.soft, padding: 12, gap: 10, borderRadius: 16 },
  summaryTitle: { fontSize: 16, marginBottom: 3 },
  edit: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  footer: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 14, borderTopWidth: 1, borderTopColor: colors.line, gap: 10 },
  error: { color: colors.red, fontSize: 14 },
  button: { backgroundColor: colors.blue, flexDirection: "row", gap: 8, alignItems: "center",
    justifyContent: "center", minHeight: 52, borderRadius: 16 },
  buttonText: { color: colors.white, fontSize: 16 },
});
