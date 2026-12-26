import Constants, { ExecutionEnvironment } from "expo-constants";
import type { ReactNode } from "react";
import { Platform } from "react-native";
import { pushProject } from "./devicePush";

const projectId = pushProject(
  Constants.easConfig?.projectId, Constants.expoConfig?.extra?.eas?.projectId, process.env.EXPO_PUBLIC_EAS_PROJECT_ID,
);
// Do not initialize Expo's native push modules inside a web preview or Expo Go.
const supported = (Platform.OS === "android" || Platform.OS === "ios") &&
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
const client: typeof import("./NativeDeviceAlerts") | undefined =
  supported && projectId ? require("./NativeDeviceAlerts") : undefined;

export function DeviceNotifications({ children }: { children: ReactNode }) {
  if (!client || !projectId) return <>{children}</>;
  return <client.DeviceProvider projectId={projectId}>{children}</client.DeviceProvider>;
}

export function DeviceAlertControl() {
  return client ? <client.AlertControl /> : null;
}
