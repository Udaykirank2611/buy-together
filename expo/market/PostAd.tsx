import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler } from "react-native";
import { supabase } from "@/integrations/supabase/client";
import type { AdLocation } from "./AdLocationField";
import { useAdPhoto } from "./AdPhoto";
import { AdSteps } from "./AdSteps";
import { AdWizardLayout } from "./AdWizardLayout";
import { adDetails, adPlace, newDraft, photoPaths, stages, validateStep, type AdKind, type Draft } from "./adPayload";
import { isVehicleCategory, postingCategories } from "./groupQuestions";
import { useDiscoveryLocation } from "./Location";
import { useMarket } from "./Market";
import { back, openListing } from "./navigation";
import { interests, useSession } from "./session";
import { Empty, Loading } from "./ui";

type Posted = { id: string; status: string };
type Form = { draft: Draft; location: AdLocation };

function restore(raw: string, kind: AdKind, userId: string): Form {
  const saved = JSON.parse(raw);
  const draft = newDraft(kind);
  for (const key of Object.keys(draft) as (keyof Draft)[]) {
    if (key !== "date" && key !== "extraImages" && typeof saved.draft[key] === "string") draft[key] = saved.draft[key];
  }
  const date = new Date(saved.draft.date);
  if (Number.isFinite(date.getTime())) draft.date = date;
  // Earlier drafts stored only image. Validate the entire gallery before previewing anything.
  draft.extraImages = saved.draft.extraImages ?? [];
  if (!Array.isArray(draft.extraImages)) throw new Error("Invalid draft photos");
  photoPaths(draft, userId, isVehicleCategory(draft.category));
  const { city, area, point, source, suggested } = saved.location;
  const attached = point && (source === "pin" || source === "place") && Number.isFinite(point.lat) && Number.isFinite(point.lng);
  return { draft, location: {
    city: typeof city === "string" ? city : "", area: typeof area === "string" ? area : "",
    point: attached ? { lat: point.lat, lng: point.lng } : null, source: attached ? source : null,
    suggested: suggested && typeof suggested === "object" ? suggested : undefined,
  } };
}

export function PostAd({ kind }: { kind: AdKind }) {
  const { user, profile } = useSession();
  const userId = user?.id ?? "";
  const { city, detectedCity } = useDiscoveryLocation();
  const suggestedCity = city || detectedCity || profile?.city || "";
  const customLocation = useRef(false);
  const { items, refresh } = useMarket();
  const offer = kind === "offer";
  const key = "dealationship:draft:" + userId + ":" + kind;
  const steps = stages(kind);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState(() => newDraft(kind));
  const [location, setLocation] = useState<AdLocation>(() => ({
    city: suggestedCity, area: "", point: null, source: null, suggested: { city: suggestedCity },
  }));
  const [ready, setReady] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [posted, setPosted] = useState<Posted>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const lock = useRef(false);
  const categories = postingCategories(interests, admin);
  const last = step === steps.length - 1;
  const nextLabel = !last ? "Next" : offer && draft.image ? "Submit offer" : "Publish " + kind;

  function clearFeedback() {
    setError("");
    setNotice("");
  }

  function edit(change: Partial<Draft>) {
    setDraft(previous => ({
      ...previous, ...change,
      ...(!offer && change.category && isVehicleCategory(change.category) !== isVehicleCategory(previous.category)
        ? { image: "", extraImages: [] } : {}),
    }));
    clearFeedback();
  }

  const photo = useAdPhoto(kind, userId, draft, edit, busy, !offer && admin && isVehicleCategory(draft.category));

  // A GPS fix can arrive after opening the form. Only prefill the city and
  // never overwrite a saved draft, a pin, or a manually edited location.
  useEffect(() => {
    if (!customLocation.current && suggestedCity) {
      setLocation(previous => previous.city === suggestedCity ? previous
        : { ...previous, city: suggestedCity, suggested: { city: suggestedCity } });
    }
  }, [suggestedCity]);

  useEffect(() => {
    let active = true;
    // Fail closed while the role loads, including for previously saved split offers.
    void Promise.resolve(supabase.rpc("is_admin")).then(({ data, error }) => {
      if (active) setAdmin(!error && data === true);
    }).catch(() => {});
    void AsyncStorage.getItem(key).then(raw => {
      if (!raw || !active) return;
      const saved = restore(raw, kind, userId);
      customLocation.current = true;
      setDraft(saved.draft);
      setLocation(saved.location);
      setNotice("Draft restored");
    }).catch(() => {
      if (active) setNotice("Couldn’t open the saved draft.");
    }).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [key, kind, userId]);

  const previous = useCallback(() => {
    if (lock.current || photo.uploading) return;
    clearFeedback();
    if (!step) back();
    else setStep(step - 1);
  }, [step, photo.uploading]);

  useFocusEffect(useCallback(() => {
    if (posted) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      previous();
      return true;
    });
    return () => subscription.remove();
  }, [posted, previous]));

  async function save() {
    if (lock.current || photo.uploading) return;
    lock.current = true;
    clearFeedback();
    try {
      await AsyncStorage.setItem(key, JSON.stringify({ draft, location }));
      setNotice("Draft saved on this device");
    } catch {
      setError("Couldn’t save your draft to this device.");
    } finally {
      lock.current = false;
    }
  }

  async function proceed() {
    if (lock.current || photo.uploading) return;
    clearFeedback();
    try {
      if (photo.error && (step === 1 || last)) throw new Error("Retry the photo upload or confirm which photos to keep.");
      validateStep(kind, step, draft, categories, location);
      if (!last) {
        setStep(step + 1);
        return;
      }
      const payload = { ...adDetails(kind, draft, categories), ...adPlace(location) };
      lock.current = true;
      setBusy(true);
      // Assemble after validation so a failed gallery can never publish a partial ad.
      payload.image = await photo.coverForSubmission();
      const result = await supabase.rpc("market_action", { action: offer ? "create_offer" : "create_group", payload });
      if (result.error) {
        if (result.error.code === "P0001") throw new Error(result.error.message);
        throw new Error("Couldn’t post your ad. Check your connection and try again.");
      }
      const id = result.data as string;
      // The write succeeded. Never let secondary reads, draft cleanup or refresh trigger a duplicate post.
      setPosted({ id, status: offer && draft.image ? "Submitted" : "Live" });
      void AsyncStorage.removeItem(key).catch(() => {});
      void refresh().catch(() => {});
      if (offer && draft.image) {
        void Promise.resolve(supabase.from("offers").select("status").eq("id", id).maybeSingle()).then(({ data }) => {
          if (data?.status) setPosted({ id, status: data.status });
        }).catch(() => {});
      }
    } catch (cause) {
      lock.current = false;
      setBusy(false);
      setError(cause instanceof Error ? cause.message : "Couldn’t post your ad. Try again.");
    }
  }

  if (!ready) return <Loading />;
  if (posted) {
    const item = items.find(row => row.type === kind && row.id === posted.id);
    const status = item?.status ?? posted.status;
    const live = !offer || ["Open", "Full", "Live"].includes(status);
    const processing = status === "Processing";
    const title = !offer ? "Your buying group is live" : live ? "Your split offer is live"
      : processing ? "Your split offer is processing" : "Your split offer was submitted";
    return <Empty icon={processing ? "pending" : "check_circle"} title={title}
      message={processing ? "An administrator will review your photos before your offer appears."
        : live ? "Buyers can now find " + draft.title.trim() + " in " + location.area.trim() + ", " + location.city.trim() + "."
          : "Your offer will appear after photo approval."}
      action={item ? "View " + kind : "Done"} onPress={() => item ? openListing(item) : back()} />;
  }

  return (
    <AdWizardLayout title={offer ? "New split offer" : "New group buy"} stages={steps} step={step}
      error={error} notice={notice} busy={busy} uploading={photo.uploading} nextLabel={nextLabel}
      previous={previous} goTo={index => { clearFeedback(); setStep(index); }} save={save} next={proceed}>
      <AdSteps stage={steps[step]} kind={kind} categories={categories} draft={draft} edit={edit}
        location={location} setLocation={value => { customLocation.current = true; clearFeedback(); setLocation(value); }} photo={photo.picker} />
    </AdWizardLayout>
  );
}
