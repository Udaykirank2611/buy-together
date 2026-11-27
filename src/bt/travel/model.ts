export const interests = [
  "Solo travel companions",
  "Group trips",
  "Weekend trips",
  "Road trips",
  "Budget travel",
  "Adventure travel",
  "Luxury travel",
  "Domestic travel",
  "International travel",
] as const;
export const destinations = [
  "Goa",
  "Manali",
  "Coorg",
  "Ooty",
  "Kerala",
  "Rajasthan",
  "Kashmir",
  "Ladakh",
  "Andaman Islands",
  "Meghalaya",
] as const;

export const joinedMessage =
  "You're on the list! We'll notify you when Travel & Tourism becomes available.";
export type MailAction = "subscribe" | "unsubscribe";
export type MailLink = { action: MailAction; token: string };
export function parseMailLink(hash: string): MailLink | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const action = params.get("action");
  const token = params.get("token");
  return (action === "subscribe" || action === "unsubscribe") &&
    token &&
    /^[a-f0-9]{64}$/.test(token)
    ? { action, token }
    : null;
}
export function travelError(error: unknown) {
  return error &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string"
    ? error.message
    : "This request could not be completed. Please try again.";
}
export type Preferences = { interests: string[]; destinations: string[] };
export type Entry = Preferences & {
  id: string;
  email: string;
  consent: boolean;
  consent_version: string;
  created_at: string;
  consent_at: string;
  withdrawn_at: string | null;
};
export type WaitlistStats = {
  total: number;
  new: number;
  active: number;
  withdrawn: number;
  days: Record<string, number>;
  interests: Record<string, number>;
  destinations: Record<string, number>;
};

export function travelCsv(entries: Entry[]) {
  function cell(raw: string) {
    const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(raw) ? "'" + raw : raw;
    return '"' + safe.replaceAll('"', '""') + '"';
  }
  const rows = [
    [
      "Email",
      "Consent",
      "Consent version",
      "Registered at",
      "Last consent at",
      "Withdrawn at",
      "Interests",
      "Destinations",
    ],
    ...entries.map((e) => [
      e.email,
      e.consent ? "Subscribed" : "Withdrawn",
      e.consent_version,
      e.created_at,
      e.consent_at,
      e.withdrawn_at ?? "",
      e.interests.join(", "),
      e.destinations.join(", "),
    ]),
  ];
  return "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n");
}
