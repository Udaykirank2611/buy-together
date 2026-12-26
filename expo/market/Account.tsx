import { useEffect, useState } from "react";
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView,
  StyleSheet, TextInput, View, useWindowDimensions, type TextInputProps,
} from "react-native";
import { Image } from "expo-image";
import Svg, { Circle, Ellipse, G, Path } from "react-native-svg";
import { interests, locations, needsPhone, useSession, type Profile } from "./session";
import { colors, Icon, Text, Wordmark } from "./ui";
import { useKeyboardInset } from "./useKeyboardInset";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMarket } from "./Market";
import { MemberRating } from "./MemberRating";
import { SplitDashboard } from "./SplitDashboard";
import { GroupActivity } from "./GroupActivity";
import { NotificationBell } from "./Notifications";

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

function WelcomeArt({ compact }: { compact: boolean }) {
  return (
    <Svg width={compact ? 146 : 228} height={compact ? 88 : 138} viewBox="0 0 228 138" accessible={false}>
      <Ellipse cx={114} cy={121} rx={78} ry={9} fill="#E6EDFF" />
      <Circle cx={115} cy={66} r={62} fill="#F0F5FF" />
      <G rotation={-10} origin="87,80">
        <Path d="M67 53V36a18 18 0 0 1 36 0v17" stroke="#193DAB" strokeWidth={6} fill="none" />
        <Path d="M47 43q0-6 6-6h67q6 0 6 6l6 67q0 8-8 8H48q-8 0-8-8Z" fill="#245AE7" />
        <Path d="M47 43q0-6 6-6h8l-4 73q0 8 8 8H48q-8 0-8-8Z" fill="#1A48C7" />
        <Path d="M68 51v5a17 17 0 0 0 34 0v-5" stroke="#FFF" strokeLinecap="round" strokeWidth={5} fill="none" />
      </G>
      <G rotation={10} origin="150,90">
        <Path d="M132 68V56a14 14 0 0 1 28 0v12" stroke="#108370" strokeWidth={5} fill="none" />
        <Path d="M115 66q0-6 6-6h51q6 0 6 6l5 46q0 7-7 7h-59q-7 0-7-7Z" fill="#67DFBA" />
        <Path d="M171 60q7 0 7 6l5 46q0 7-7 7h-12q7 0 7-7l-5-52Z" fill="#32B996" />
        <Path d="M134 101l21-24" stroke="#07594F" strokeLinecap="round" strokeWidth={4} />
        <Circle cx={136} cy={80} r={4} fill="#07594F" />
        <Circle cx={153} cy={98} r={4} fill="#07594F" />
      </G>
      <Path d="M166 10q1 14 14 15-13 1-14 15-1-14-14-15 13-1 14-15ZM25 63q1 9 10 10-9 1-10 10-1-9-10-10 9-1 10-10Z" fill="#FFAB54" />
      <Circle cx={201} cy={85} r={4} fill="#809FFB" />
      <Circle cx={36} cy={32} r={3} fill="#67DFBA" />
    </Svg>
  );
}

const benefits = [
  { icon: "bookmark", label: "Save offers for later", color: colors.blue },
  { icon: "group", label: "Split deals and join group buys", color: colors.green },
  { icon: "chat_bubble", label: "Chat with buyers and sellers", color: "#7451BF" },
];

type AccountProps = { onBack?: () => void };

function BackButton({ onBack }: AccountProps) {
  if (!onBack) return null;
  return <Pressable accessibilityRole="button" accessibilityLabel="Go back" style={s.back} onPress={onBack}>
    <Icon name="arrow_back" />
  </Pressable>;
}

function SignedOut({ onBack }: AccountProps) {
  const { error, hasSession, retry, signIn, signingIn } = useSession();
  const compact = useWindowDimensions().height < 735;
  return (
    <ScrollView contentContainerStyle={s.welcome} showsVerticalScrollIndicator={false}>
      <View style={s.welcomeHeader}>
        <View style={s.backSlot}><BackButton onBack={onBack} /></View>
        <Wordmark />
        <View style={s.backSlot} />
      </View>
      <View style={[s.welcomeBody, compact && s.compact]}>
        <View style={s.hero}>
          <WelcomeArt compact={compact} />
          <Text accessibilityRole="header" weight="heading" style={s.welcomeTitle}>
            {hasSession ? "Can’t open your account" : "Your deals in one place"}
          </Text>
        </View>
        {!hasSession && (
          <View style={s.benefits}>
            {benefits.map(({ icon, label, color }) => (
              <View key={icon} style={s.benefit}>
                <View style={[s.benefitIcon, { backgroundColor: color + "12" }]}><Icon name={icon} color={color} filled size={19} /></View>
                <Text weight="medium" style={s.benefitText}>{label}</Text>
              </View>
            ))}
          </View>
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
          <View style={s.signIn}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: signingIn || previewOnly }}
              disabled={signingIn || previewOnly}
              onPress={() => void signIn()}
              style={[s.google, previewOnly && s.preview]}
              android_ripple={{ color: colors.soft }}
            >
              <View style={s.googleRow}>
                {signingIn ? <ActivityIndicator color={colors.blue} /> : <GoogleMark />}
                <Text weight="bold" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={s.googleText}>
                  {signingIn ? "Opening Google…" : "Continue with Google"}
                </Text>
              </View>
            </Pressable>
            <Text style={s.hint}>
              {previewOnly ? "Open the installed app to sign in with Google." : "Already use Dealationship on the web? Choose the same Google account."}
            </Text>
          </View>
        )}
      </View>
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
  const { bottom } = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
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
    <KeyboardAvoidingView behavior={Platform.OS === "web" ? undefined : "padding"}
      style={[s.fill, keyboard > 0 && { paddingBottom: Math.max(0, keyboard - bottom) }]}>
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

export function Account({ onBack }: AccountProps) {
  const { loading, profile, user, error } = useSession();
  const { refresh, refreshing } = useMarket();
  const [editing, setEditing] = useState(false);
  const [failedPhoto, setFailedPhoto] = useState<string>();
  useEffect(() => {
    if (user && profile?.complete) void refresh();
  }, [user, profile?.complete, refresh]);
  if (loading) return <ActivityIndicator style={s.fill} color={colors.blue} />;
  if (!user || !profile) return <SignedOut onBack={onBack} />;
  if (editing || !profile.complete) {
    return <>
      {onBack && <View style={s.profileBack}><BackButton onBack={onBack} /></View>}
      <EditProfile key={user.id} profile={profile} close={() => setEditing(false)} />
    </>;
  }
  return (
    <ScrollView contentContainerStyle={[s.content, s.account]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.blue} />}>
      <View style={s.header}>
        <BackButton onBack={onBack} />
        <Text accessibilityRole="header" weight="heading" style={[s.title, s.fill]}>My account</Text>
        <Pressable accessibilityRole="button" style={s.edit} onPress={() => setEditing(true)}>
          <Icon name="edit" color={colors.blue} size={17} />
          <Text weight="bold" style={s.link}>Edit profile</Text>
        </Pressable>
      </View>
      <View style={s.identity}>
        {profile.avatar && failedPhoto !== profile.avatar ? (
          <Image source={{ uri: profile.avatar }} style={s.avatar} onError={() => setFailedPhoto(profile.avatar)} />
        ) : (
          <View style={s.avatar}>
            <Text weight="heading" style={s.initial}>{profile.name.slice(0, 1).toUpperCase()}</Text>
          </View>
        )}
        <View style={s.fill}>
          <Text weight="heading" style={s.name}>{profile.name}</Text>
          <Text numberOfLines={1} style={s.help}>{user.email}</Text>
          <MemberRating id={user.id} />
        </View>
        <NotificationBell />
      </View>
      <SplitDashboard />
      <GroupActivity userId={user.id} />
      <Text accessibilityRole="header" weight="heading" style={s.subtitle}>Personal details</Text>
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
      {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      <SignOut />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  welcome: { flexGrow: 1, width: "100%", maxWidth: 490, alignSelf: "center", paddingHorizontal: 18, paddingBottom: 16 },
  welcomeHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 64 },
  backSlot: { width: 44 },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  profileBack: { paddingTop: 6, paddingHorizontal: 18 },
  welcomeBody: { flexGrow: 1, justifyContent: "center", alignItems: "center", gap: 24, paddingTop: 14, paddingBottom: 28 },
  compact: { gap: 14, paddingTop: 2, paddingBottom: 16 },
  hero: { gap: 12, alignItems: "center" },
  welcomeTitle: { fontSize: 24, lineHeight: 31, letterSpacing: -0.8, color: colors.ink, textAlign: "center" },
  benefits: { alignSelf: "stretch", paddingVertical: 14, paddingHorizontal: 16, borderRadius: 22, gap: 12, backgroundColor: "#F6F8FC" },
  benefit: { flexDirection: "row", alignItems: "center", gap: 12 },
  benefitIcon: { alignItems: "center", justifyContent: "center", width: 34, height: 34, borderRadius: 12 },
  benefitText: { flex: 1, fontSize: 14.5, lineHeight: 21 },
  signIn: { alignSelf: "stretch", alignItems: "center", gap: 10 },
  hint: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: "center", maxWidth: 316 },
  title: { fontSize: 26, letterSpacing: -0.8, color: colors.ink, flexShrink: 1 },
  google: { alignSelf: "stretch", minHeight: 54, paddingHorizontal: 12, paddingVertical: 12, borderWidth: 1.5, borderColor: "#A6B9DB", backgroundColor: colors.white, borderRadius: 16, justifyContent: "center", overflow: "hidden" },
  googleRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  googleText: { flexShrink: 1, textAlign: "center", color: colors.ink, fontSize: 16, includeFontPadding: false },
  preview: { borderColor: colors.line, backgroundColor: colors.bg },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 40 },
  content: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 40, gap: 20 },
  account: { width: "100%", maxWidth: 680, alignSelf: "center", paddingTop: 12, paddingHorizontal: 18, gap: 18 },
  edit: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 12, minHeight: 44, backgroundColor: colors.soft, borderRadius: 16 },
  subtitle: { fontSize: 18, marginBottom: -8, letterSpacing: -0.4 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  identity: { flexDirection: "row", alignItems: "center", gap: 14, paddingBottom: 19, borderBottomWidth: 1, borderColor: colors.line },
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
