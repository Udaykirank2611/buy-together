import type { User } from "@supabase/supabase-js";
import { Platform } from "react-native";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { startGoogleSignIn } from "./google";
import { vehicleType } from "./features";

export const locations: Record<string, string> = {
  Hyderabad: "Telangana", Bengaluru: "Karnataka", Chennai: "Tamil Nadu",
  Pune: "Maharashtra", Mumbai: "Maharashtra", Delhi: "Delhi",
};

export const interests = [
  "Cars", "Bikes and Scooters", "Electronics", "Fashion", "Groceries", "Home Appliances",
  "Furniture", "Beauty", "Fitness", "Home Improvement", "Building Materials", "Other",
];

export type Profile = {
  name: string;
  city: string;
  state: string;
  locality: string;
  avatar: string;
  interests: string[];
  phone: string;
  complete: boolean;
};

export function needsPhone(selected: string[]) {
  return selected.some(category => vehicleType(category) !== null);
}

export function normalizePhone(value: string) {
  const digits = value.replace(/[\s()-]/g, "");
  if (/^\d{10}$/.test(digits)) return "+91" + digits;
  return /^\+[1-9]\d{7,14}$/.test(digits) ? digits : "";
}

type SessionContextValue = {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signingIn: boolean;
  error: string;
  hasSession: boolean;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  retry: () => void;
  saveProfile: (details: Profile) => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);
const configured = Boolean(process.env.EXPO_PUBLIC_SUPABASE_URL && process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const unavailable = "Sign-in is unavailable on this build. Please try again later.";

export function profilePhoto(photo: unknown) {
  if (typeof photo !== "string") return "";
  if (photo.startsWith("https://")) return photo;
  const origin = process.env.EXPO_PUBLIC_LOVABLE_API_URL?.replace(/\/+$/, "");
  return origin && photo.startsWith("/api/public/media/avatars/") ? origin + photo : "";
}

async function loadBuyer(id: string) {
  const { data, error } = await supabase.auth.getUser();
  if (error || data.user?.id !== id) throw new Error("Could not verify your sign-in. Please try again.");
  const user = data.user;
  const [account, settings] = await Promise.all([
    supabase.from("profiles").select("name,avatar,city,status").eq("id", id).single(),
    supabase.from("user_preferences").select("state,interests,preferences").eq("userId", id).single(),
  ]);
  if (!account.data || !settings.data) throw new Error("Could not load your profile. Check your connection and try again.");
  if (account.data.status !== "active") throw new Error("Your account is suspended. Contact Dealationship for help.");

  const { name, city, avatar } = account.data;
  const { state, interests, preferences } = settings.data;
  const savedPhone = typeof preferences?.contact_phone === "string" ? preferences.contact_phone : undefined;
  const legacyPhone = user.user_metadata.contact_phone;
  const selected: string[] = interests ?? [];
  const profile: Profile = {
    name: name || (typeof user.user_metadata.full_name === "string" ? user.user_metadata.full_name : ""),
    city: city || "Hyderabad",
    state: state || locations[city || "Hyderabad"] || "",
    locality: typeof preferences?.locality === "string" ? preferences.locality : "",
    avatar: profilePhoto(avatar || user.user_metadata.avatar_url),
    interests: selected,
    phone: savedPhone ?? (typeof legacyPhone === "string" && legacyPhone !== "+91" ? legacyPhone : ""),
    complete: Boolean(
      name?.trim() && city?.trim() && state?.trim() &&
      (preferences?.onboarding_complete === true || user.user_metadata.onboarding_complete === true) &&
      (!needsPhone(selected) || normalizePhone(savedPhone || "")),
    ),
  };
  return { user, profile };
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [buyer, setBuyer] = useState<{ user: User; profile: Profile } | null>(null);
  const [sessionId, setSessionId] = useState<string | null>();
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState(configured ? "" : unavailable);
  const [signingIn, setSigningIn] = useState(false);
  const signingInRef = useRef(false);

  useEffect(() => {
    if (!configured) return;
    // INITIAL_SESSION restores the encrypted device session. Keep all network
    // work outside this callback so it cannot block the SDK's session lock.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setSessionId(session?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!configured) return;
    let active = true;
    setBuyer(null);
    setError("");
    if (sessionId) {
      void loadBuyer(sessionId).then(
        (next) => { if (active) setBuyer(next); },
        (cause) => {
          if (active) setError(cause instanceof Error ? cause.message : "Could not load your profile.");
        },
      );
    }
    return () => { active = false; };
  }, [sessionId, attempt]);

  async function signIn() {
    if (!configured || signingInRef.current || sessionId) return;
    signingInRef.current = true;
    setSigningIn(true);
    setError("");
    try {
      await startGoogleSignIn();
    } catch {
      setError("Google sign-in could not be completed. Please try again.");
    } finally {
      signingInRef.current = false;
      setSigningIn(false);
    }
  }

  async function signOut() {
    try {
      // Unregister before discarding the JWT. Session deletion also cascades on the server.
      if (Platform.OS !== "web" && buyer) {
        try {
          await supabase.rpc("market_action", { action: "mobile_device", payload: { enabled: false } })
            .abortSignal(AbortSignal.timeout(3000));
        } catch {
          // A network failure must never prevent local sign-out.
        }
      }
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
      setSessionId(null);
      setBuyer(null);
    } catch {
      setError("Could not sign out. Check your connection and try again.");
    }
  }

  async function saveProfile(input: Profile) {
    if (!buyer) throw new Error("Please sign in again.");
    const name = input.name.trim();
    const city = input.city.trim();
    const state = input.state.trim();
    const locality = input.locality.trim();
    const phone = normalizePhone(input.phone);
    if (name.length < 2) throw new Error("Enter your full name.");
    if (city.length < 2 || state.length < 2) throw new Error("Enter your city and state.");
    if (locality.length < 2) throw new Error("Enter your locality.");
    if (!phone && (input.phone.trim() || needsPhone(input.interests))) {
      throw new Error("Use a 10-digit Indian phone number or include your country code.");
    }
    const { error } = await supabase.rpc("market_action", {
      action: "profile",
      payload: {
        name, city, state, interests: input.interests,
        preferences: { contact_phone: phone, locality, onboarding_complete: true },
      },
    });
    if (error) throw new Error("Could not save your profile. Please try again.");
    const profile = { ...input, name, city, state, locality, phone, complete: true };
    setBuyer((current) => current?.user.id === buyer.user.id ? { ...current, profile } : current);
  }

  const current = buyer?.user.id === sessionId ? buyer : null;
  const loading = configured && (sessionId === undefined || Boolean(sessionId && !current && !error));
  return (
    <SessionContext.Provider value={{
      user: current?.user ?? null, profile: current?.profile ?? null,
      loading, signingIn, error, hasSession: Boolean(sessionId),
      signIn, signOut, retry: () => setAttempt((value) => value + 1), saveProfile,
    }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const session = useContext(SessionContext);
  if (!session) throw new Error("Wrap the app in SessionProvider.");
  return session;
}
