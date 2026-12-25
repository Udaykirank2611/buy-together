import type { LocationObject, LocationPermissionResponse } from "expo-location";
import { point, type Point } from "./geo";

type Provider = Pick<typeof import("expo-location"),
  "getForegroundPermissionsAsync" | "requestForegroundPermissionsAsync" | "hasServicesEnabledAsync" |
  "getCurrentPositionAsync" | "getLastKnownPositionAsync" | "Accuracy">;

export type Issue = "denied" | "blocked" | "disabled" | "unavailable";
export type Origin = { position: Point; approximate: boolean; recent?: boolean };

export async function withTimeout<T>(operation: Promise<T>, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), ms); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

const maxAge = 120_000;

function fix(result: LocationObject | null, coarse: boolean, cached = false): Origin | null {
  if (!result || !Number.isFinite(result.timestamp) || Date.now() - result.timestamp > maxAge) return null;
  const { latitude, longitude, accuracy } = result.coords;
  const position = point(latitude, longitude);
  if (!position || (accuracy != null && accuracy > 5000)) return null;
  return { position, approximate: cached || coarse || accuracy == null || accuracy > 100, recent: cached };
}

function accessIssue(reason: unknown): Issue | null {
  const code = (reason as { code?: unknown } | null)?.code;
  if (code === 1 || code === "E_LOCATION_UNAUTHORIZED") return "blocked";
  if (code === "E_LOCATION_SETTINGS_UNSATISFIED" || code === "E_LOCATION_SERVICES_DISABLED") return "disabled";
  return null;
}

// Web geolocation already prompts on the first fix. Avoid a second position request
// or a dependency on navigator.permissions, which some mobile browsers don't expose.
export async function deviceLocation(provider: Provider, platform: string, explicit: boolean): Promise<Origin | Issue> {
  const web = platform === "web";
  let permission: LocationPermissionResponse | undefined;
  if (!web) {
    try {
      permission = await provider.getForegroundPermissionsAsync();
      if (!permission.granted && permission.canAskAgain && (explicit || permission.status === "undetermined")) {
        permission = await provider.requestForegroundPermissionsAsync();
      }
      if (!permission.granted) return permission.canAskAgain ? "denied" : "blocked";
      // On Android a user-initiated request can show the system's location services dialog.
      if (!(platform === "android" && explicit) && !await provider.hasServicesEnabledAsync()) return "disabled";
    } catch (error) {
      return accessIssue(error) ?? "unavailable";
    }
  }

  const coarse = permission?.android?.accuracy === "coarse" || permission?.ios?.accuracy === "reduced";
  const options = {
    accuracy: coarse ? provider.Accuracy.Balanced : provider.Accuracy.High,
    mayShowUserSettingsDialog: explicit,
    maximumAge: 0,
    timeout: 10_000,
  };
  try {
    const result = await withTimeout(provider.getCurrentPositionAsync(options), 12_000);
    const fresh = fix(result, coarse);
    if (fresh) return fresh;
  } catch (error) {
    const issue = accessIssue(error);
    if (issue) return issue;
  }

  // Never fall back to a cached location if the user disabled access or location services.
  if (!web) {
    try {
      if (!(await provider.getForegroundPermissionsAsync()).granted) return "denied";
      if (!await provider.hasServicesEnabledAsync()) return "disabled";
      const last = await withTimeout(provider.getLastKnownPositionAsync({ maxAge, requiredAccuracy: 1000 }), 1200);
      const cached = fix(last, coarse, true);
      if (cached) return cached;
    } catch (error) {
      const issue = accessIssue(error);
      if (issue) return issue;
    }
  }

  if (!coarse) {
    try {
      const fallback = { accuracy: provider.Accuracy.Balanced, mayShowUserSettingsDialog: false, maximumAge: 0, timeout: 4000 };
      const result = await withTimeout(provider.getCurrentPositionAsync(fallback), 4500);
      return fix(result, false) ?? "unavailable";
    } catch (error) {
      return accessIssue(error) ?? "unavailable";
    }
  }
  return "unavailable";
}
