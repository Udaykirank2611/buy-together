import { useState } from "react";
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, TextInput, View, type TextInputProps,
} from "react-native";
import { Image } from "expo-image";
import Svg, { Path } from "react-native-svg";
import { interests, locations, needsPhone, useSession, type Profile } from "./session";
import { RoomsStatus } from "./RoomsLocked";
import { colors, Icon, Text, Wordmark } from "./ui";
import { PhotoButton } from "./PhotoViewer";

// Google blocks its sign-in page inside the preview frame, so the browser build cannot finish this flow.
const previewOnly = Platform.OS === "web";

function GoogleMark() {
  return (
    <Svg width={21} height={21} viewBox="0 0 24 24">
      <Path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <Path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <Path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <Path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </Svg>
  );
}

function SignOut() {
  const { signOut } = useSession();
  const [busy, setBusy] = useState(false);
  return (
    <Pressable
      accessibilityRole="button" disabled={busy} style={s.signOut}
      onPress={async () => {
        setBusy(true);
        await signOut();
        setBusy(false);
      }}
    >
      <Icon name="logout" color={colors.red} size={20} />
      <Text weight="bold" style={{ color: colors.red }}>{busy ? "Signing out…" : "Sign out"}</Text>
    </Pressable>
  );
}

function SignedOut() {
  const { error, hasSession, retry, signIn, signingIn } = useSession();
  return (
    <ScrollView contentContainerStyle={s.welcome}>
      <Wordmark />
      <View style={s.welcomeBody}>
        <View style={s.hero}>
          <Icon name="account_circle" size={54} color={colors.blue} filled />
        </View>
        <Text weight="heading" style={s.title}>{hasSession ? "Can’t open your account" : "Your account"}</Text>
        {!hasSession && (
          <Text style={s.intro}>Sign in to join deals, save favourites and pick up your chats on any device.</Text>
        )}
        {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
        {hasSession ? (
          <>
            <Pressable accessibilityRole="button" onPress={retry} style={s.primary}>
              <Text weight="bold" style={s.primaryText}>Try again</Text>
            </Pressable>
            <SignOut />
          </>
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: signingIn || previewOnly }}
              disabled={signingIn || previewOnly}
              onPress={() => void signIn()}
              style={({ pressed }) => [s.google, pressed && { backgroundColor: colors.soft }, previewOnly && { opacity: 0.5 }]}
            >
              {signingIn ? <ActivityIndicator color={colors.blue} /> : <GoogleMark />}
              <Text weight="bold" style={s.googleText}>{signingIn ? "Opening Google…" : "Continue with Google"}</Text>
            </Pressable>
            {previewOnly && (
              <Text style={s.intro}>Google sign-in works in the installed phone app, not in this preview.</Text>
            )}
          </>
        )}
      </View>
      <RoomsStatus />
    </ScrollView>
  );
}

function Input({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={s.field}>
      <Text weight="bold" style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label} style={s.input}
        autoCapitalize="words" maxLength={80} placeholderTextColor={colors.muted}
        selectionColor={colors.blue} {...props}
      />
    </View>
  );
}

function EditProfile({ profile, close }: { profile: Profile; close: () => void }) {
  const { saveProfile, error: sessionError } = useSession();
  const [draft, setDraft] = useState(profile);
  const [accepted, setAccepted] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const required = needsPhone(draft.interests);

  function edit(fields: Partial<Profile>) {
    setDraft((current) => ({ ...current, ...fields }));
    setError("");
  }

  async function submit() {
    if (saving) return;
    if (!profile.complete && !accepted) {
      setError("Please accept the community terms to continue.");
      return;
    }
    setSaving(true);
    try {
      await saveProfile(draft);
      close();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your profile. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={s.fill}>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={s.header}>
          <Text weight="heading" style={s.title}>{profile.complete ? "Edit profile" : "Set up your profile"}</Text>
          {profile.complete && (
            <Pressable onPress={close} disabled={saving} accessibilityRole="button" hitSlop={10}>
              <Text weight="bold" style={s.link}>Cancel</Text>
            </Pressable>
          )}
        </View>
        <Input label="Full name" autoComplete="name" value={draft.name} onChangeText={(name) => edit({ name })} />
        <Input
          label="City" value={draft.city} placeholder="Hyderabad"
          onChangeText={(city) => {
            const match = Object.keys(locations).find((value) => value.toLowerCase() === city.trim().toLowerCase());
            edit(match ? { city: match, state: locations[match] } : { city });
          }}
        />
        <Input label="State" value={draft.state} onChangeText={(state) => edit({ state })} />
        <Input label="Locality" maxLength={120} value={draft.locality} placeholder="Your neighbourhood" onChangeText={(locality) => edit({ locality })} />
        <View style={s.field}>
          <Text weight="bold" style={s.label}>Shopping interests</Text>
          <View style={s.chips}>
            {interests.map((value) => {
              const selected = draft.interests.includes(value);
              return (
                <Pressable
                  key={value} accessibilityRole="checkbox" accessibilityState={{ checked: selected }}
                  style={[s.chip, selected && s.selected]}
                  onPress={() => edit({
                    interests: selected ? draft.interests.filter((item) => item !== value) : [...draft.interests, value],
                  })}
                >
                  {selected && <Icon name="check" size={16} color={colors.blue} />}
                  <Text weight="medium" style={[s.chipText, selected && s.link]}>{value}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <View style={s.field}>
          <Input
            label={required ? "Mobile number (required)" : "Mobile number (optional)"}
            keyboardType="phone-pad" autoComplete="tel" placeholder="98765 43210" maxLength={32}
            value={draft.phone} onChangeText={(phone) => edit({ phone })}
          />
          <Text style={s.help}>Required for car, bike and scooter interests. Your number stays off your public profile.</Text>
        </View>
        {!profile.complete && (
          <View style={s.field}>
            <Pressable
              accessibilityRole="checkbox" accessibilityState={{ checked: accepted }}
              onPress={() => { setAccepted(!accepted); setError(""); }} style={s.row}
            >
              <Icon name={accepted ? "check_box" : "check_box_outline_blank"} color={colors.blue} size={24} />
              <Text weight="medium">I accept the community terms.</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setShowTerms(!showTerms)} hitSlop={6}>
              <Text weight="bold" style={s.link}>{showTerms ? "Hide terms" : "Read terms"}</Text>
            </Pressable>
            {showTerms && (
              <Text style={s.help}>
                Share accurate listings, communicate respectfully and report misleading offers. Meet in public and protect personal details. Joining a group expresses interest. Buyers agree on prices and pay sellers directly. Target discounts are estimates.
              </Text>
            )}
          </View>
        )}
        {!!(error || sessionError) && <Text accessibilityRole="alert" style={s.error}>{error || sessionError}</Text>}
        <Pressable style={[s.primary, saving && { opacity: 0.6 }]} onPress={submit} disabled={saving} accessibilityRole="button">
          {saving && <ActivityIndicator color={colors.white} />}
          <Text weight="bold" style={s.primaryText}>{saving ? "Saving…" : "Save profile"}</Text>
        </Pressable>
        {!profile.complete && !saving && <SignOut />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Account() {
  const { loading, profile, user, error } = useSession();
  const [editing, setEditing] = useState(false);
  const [failedPhoto, setFailedPhoto] = useState<string>();
  if (loading) return <ActivityIndicator style={s.fill} color={colors.blue} />;
  if (!user || !profile) return <SignedOut />;
  if (editing || !profile.complete) {
    return <EditProfile key={user.id} profile={profile} close={() => setEditing(false)} />;
  }
  return (
    <ScrollView contentContainerStyle={s.content}>
      <Text weight="heading" style={s.title}>My account</Text>
      <View style={s.identity}>
        {profile.avatar && failedPhoto !== profile.avatar ? (
          <PhotoButton source={profile.avatar} title={profile.name} style={s.avatar} privatePhoto>
            <Image source={{ uri: profile.avatar }} style={s.avatar} onError={() => setFailedPhoto(profile.avatar)} />
          </PhotoButton>
        ) : (
          <View style={s.avatar}>
            <Text weight="heading" style={s.initial}>{profile.name.slice(0, 1).toUpperCase()}</Text>
          </View>
        )}
        <View style={s.fill}>
          <Text weight="heading" style={s.name}>{profile.name}</Text>
          <Text numberOfLines={1} style={s.help}>{user.email}</Text>
        </View>
      </View>
      <View style={s.details}>
        <View style={s.row}>
          <Icon name="location_on" color={colors.blue} size={22} />
          <View style={s.fill}>
            <Text style={s.help}>Location</Text>
            <Text weight="medium">{[profile.locality, profile.city, profile.state].filter(Boolean).join(", ")}</Text>
          </View>
        </View>
        <View style={s.divider} />
        <View style={s.row}>
          <Icon name="phone" color={colors.blue} size={22} />
          <View style={s.fill}>
            <Text style={s.help}>Private mobile number</Text>
            <Text weight="medium">{profile.phone || "Not added"}</Text>
          </View>
        </View>
      </View>
      <View style={s.field}>
        <Text weight="bold" style={s.label}>Shopping interests</Text>
        {profile.interests.length > 0 ? (
          <View style={s.chips}>
            {profile.interests.map((item) => (
              <View key={item} style={[s.chip, s.selected]}>
                <Text weight="medium" style={[s.chipText, s.link]}>{item}</Text>
              </View>
            ))}
          </View>
        ) : <Text style={s.help}>No interests selected</Text>}
      </View>
      <Pressable accessibilityRole="button" style={s.primary} onPress={() => setEditing(true)}>
        <Icon name="edit" color={colors.white} size={19} />
        <Text weight="bold" style={s.primaryText}>Edit profile</Text>
      </Pressable>
      {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      <RoomsStatus />
      <SignOut />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  welcome: { flexGrow: 1, paddingHorizontal: 22, paddingVertical: 20 },
  welcomeBody: { flex: 1, justifyContent: "center", alignItems: "center", gap: 15, paddingBottom: 46 },
  hero: { width: 92, height: 92, borderRadius: 46, backgroundColor: colors.soft, justifyContent: "center", alignItems: "center" },
  title: { fontSize: 26, letterSpacing: -0.8, color: colors.ink, flexShrink: 1 },
  intro: { fontSize: 15, lineHeight: 23, textAlign: "center", color: colors.muted, maxWidth: 310 },
  google: { alignSelf: "stretch", minHeight: 54, borderWidth: 1, borderColor: "#BAC6D8", backgroundColor: colors.white, borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, marginTop: 10 },
  googleText: { color: colors.ink, fontSize: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 40 },
  content: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 40, gap: 20 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  identity: { flexDirection: "row", alignItems: "center", gap: 16 },
  avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  initial: { color: colors.blue, fontSize: 30 },
  name: { color: colors.ink, fontSize: 20, letterSpacing: -0.4 },
  details: { borderWidth: 1, borderRadius: 20, borderColor: colors.line, padding: 18, gap: 14, backgroundColor: colors.white },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
  field: { gap: 8 },
  label: { fontSize: 14, color: colors.ink },
  help: { fontSize: 13, lineHeight: 20, color: colors.muted },
  error: { fontSize: 14, color: colors.red, lineHeight: 21 },
  input: { paddingHorizontal: 14, paddingVertical: 12, minHeight: 50, backgroundColor: colors.white, fontSize: 16, borderRadius: 13, borderWidth: 1, borderColor: colors.line, color: colors.ink },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 9, borderWidth: 1, borderColor: colors.line, borderRadius: 18, gap: 5 },
  chipText: { fontSize: 13 },
  selected: { borderColor: "#C6D9FB", backgroundColor: colors.soft },
  link: { color: colors.blue },
  primary: { alignSelf: "stretch", minHeight: 52, backgroundColor: colors.blue, borderRadius: 15, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8 },
  primaryText: { color: colors.white, fontSize: 16 },
  signOut: { flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", minHeight: 46 },
});
