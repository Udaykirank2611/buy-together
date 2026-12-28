import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useToast } from "@/components/ui/Toast";
import { supabase } from "@/integrations/supabase/client";
import { AdSteps } from "./AdSteps";
import { AdWizardLayout } from "./AdWizardLayout";
import type { Draft } from "./adPayload";
import type { AdLocation } from "./adPin";
import { postingCategories } from "./groupQuestions";
import { useMarket } from "./Market";
import { back } from "./navigation";
import { interests } from "./session";
import { splitDraft, splitEditPayload, type OwnedSplit } from "./splitEdit";
import { editSplit, loadOwnedSplit } from "./splits";
import { colors, Empty, Icon, Loading, Text } from "./ui";

export function EditSplit({ id, userId }: { id: string; userId: string }) {
  const [data, setData] = useState<{ offer: OwnedSplit | null; admin: boolean }>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setFailed(false);
    void Promise.all([loadOwnedSplit(id, userId), supabase.rpc("is_admin")]).then(([offer, role]) => {
      if (active) setData({ offer, admin: !role.error && role.data === true });
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [id, userId, retry]);

  if (failed) return <Empty icon="cloud_off" title="Couldn’t load your offer" message="Check your connection and try again."
    action="Try again" onPress={() => setRetry(value => value + 1)} />;
  if (!data) return <Loading />;
  if (!data.offer) return <Empty icon="lock" title="Editing unavailable" message="You can edit your own published split offers until they’re completed or closed."
    action="Go back" onPress={back} />;
  return <Editor offer={data.offer} categories={postingCategories(interests, data.admin)} />;
}

function Editor({ offer, categories }: { offer: OwnedSplit; categories: string[] }) {
  const [{ draft, location }, setForm] = useState(() => splitDraft(offer));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const { refresh } = useMarket();
  const toast = useToast();

  function edit(change: Partial<Draft>) {
    setForm(previous => ({ ...previous, draft: { ...previous.draft, ...change } }));
    setError("");
  }
  function setLocation(value: AdLocation) {
    setForm(previous => ({ ...previous, location: value }));
    setError("");
  }

  async function save() {
    if (saving.current) return;
    try {
      const payload = splitEditPayload(offer, draft, location, categories);
      saving.current = true;
      setBusy(true);
      setError("");
      await editSplit(payload);
    } catch (cause) {
      saving.current = false;
      setBusy(false);
      setError(cause instanceof Error ? cause.message : "Couldn’t save your changes. Try again.");
      return;
    }
    void refresh().catch(() => {});
    toast.show({ message: "Split offer updated" });
    back();
  }

  return (
    <AdWizardLayout title="Edit split offer" error={error} busy={busy} previous={back} next={save} nextLabel="Save changes">
      <View style={s.notice}>
        <Icon name="notifications" color={colors.blue} size={21} />
        <Text style={s.note}>
          {Date.parse(offer.expiresAt) <= Date.now() && "This offer has expired. Set a new expiry under Offer terms to renew it. "}
          We’ll notify current buyers when you save changes. Your photos stay the same.
        </Text>
      </View>
      {["Product", "Offer terms", "Location"].map(stage => (
        <View key={stage} style={s.section}>
          <Text accessibilityRole="header" weight="heading" style={s.heading}>{stage}</Text>
          <AdSteps stage={stage} kind="offer" categories={categories} draft={draft} edit={edit}
            location={location} setLocation={setLocation} photo={null} editing={{ locked: offer.joined > 1 }} />
        </View>
      ))}
    </AdWizardLayout>
  );
}

const s = StyleSheet.create({
  notice: { flexDirection: "row", gap: 10, padding: 14, borderRadius: 16, backgroundColor: colors.soft },
  note: { flex: 1, lineHeight: 20, fontSize: 14 },
  section: { gap: 14 },
  heading: { fontSize: 19, letterSpacing: -0.5 },
});
