import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { finishGoogleSignIn } from "@/market/google";
import { colors, Text } from "@/market/ui";

export default function GoogleCallback() {
  const router = useRouter();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (typeof code !== "string" || !code) {
      setFailed(true);
      return;
    }
    let active = true;
    void finishGoogleSignIn(code).then(
      () => { if (active) router.replace("/"); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [code, router]);

  return (
    <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 28, gap: 16, backgroundColor: colors.white }}>
      {failed ? (
        <>
          <Text weight="bold">Google sign-in wasn’t completed.</Text>
          <Pressable accessibilityRole="button" onPress={() => router.replace("/")} style={{ padding: 14 }}>
            <Text weight="bold" style={{ color: colors.blue }}>Return to Dealationship</Text>
          </Pressable>
        </>
      ) : (
        <>
          <ActivityIndicator color={colors.blue} />
          <Text weight="medium">Opening your account…</Text>
        </>
      )}
    </View>
  );
}
