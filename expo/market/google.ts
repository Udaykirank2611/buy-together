import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import * as Linking from "expo-linking";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";
import { supabase } from "@/integrations/supabase/client";
import config from "../app.json";

const pendingKey = "dealationship.google.verifier";
const web = Platform.OS === "web";
const expired = "Your sign-in link has expired. Please start again.";

async function clearVerifier() {
  if (web) await AsyncStorage.removeItem(pendingKey);
  else await SecureStore.deleteItemAsync(pendingKey);
}

// The generated client has implicit flow enabled. Bind a one-time code to this
// device with PKCE so a custom-scheme deep link never carries session tokens.
async function exchange(code: string) {
  const saved = web
    ? await AsyncStorage.getItem(pendingKey)
    : await SecureStore.getItemAsync(pendingKey);
  if (!saved) throw new Error(expired);
  const { verifier, createdAt } = JSON.parse(saved);
  if (!verifier || Date.now() - createdAt > 10 * 60_000) throw new Error(expired);
  const response = await fetch(process.env.EXPO_PUBLIC_SUPABASE_URL + "/auth/v1/token?grant_type=pkce", {
    method: "POST",
    headers: {
      apikey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
  });
  if (!response.ok) throw new Error(expired);
  const { access_token, refresh_token } = await response.json();
  if (!access_token || !refresh_token) throw new Error(expired);
  await clearVerifier();
  const { error } = await supabase.auth.setSession({ access_token, refresh_token });
  if (error) throw new Error(expired);
}

// On Android the router and the browser session can receive the same link.
let currentExchange: { code: string; result: Promise<void> } | undefined;
export function finishGoogleSignIn(code: string) {
  if (currentExchange?.code !== code) {
    currentExchange = { code, result: exchange(code) };
  }
  return currentExchange.result;
}

export async function startGoogleSignIn() {
  const redirectTo = web ? Linking.createURL("auth/callback") : config.expo.scheme + "://auth/callback";
  const verifier = Crypto.randomUUID() + Crypto.randomUUID();
  const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
    encoding: Crypto.CryptoEncoding.BASE64,
  });
  const challenge = digest.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const saved = JSON.stringify({ verifier, createdAt: Date.now() });
  if (web) await AsyncStorage.setItem(pendingKey, saved);
  else await SecureStore.setItemAsync(pendingKey, saved);

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      skipBrowserRedirect: !web,
      queryParams: { prompt: "select_account", code_challenge: challenge, code_challenge_method: "s256" },
    },
  });
  if (error || !data.url) throw new Error("Could not open Google sign-in.");
  if (web) return;

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== "success") {
    await clearVerifier();
    return;
  }
  const callback = new URL(result.url);
  if (result.url.split(/[?#]/)[0] !== redirectTo) throw new Error(expired);
  const code = callback.searchParams.get("code");
  if (!code) throw new Error("Google sign-in was cancelled.");
  await finishGoogleSignIn(code);
}
