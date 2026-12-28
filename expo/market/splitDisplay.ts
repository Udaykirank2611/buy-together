import type { SplitHistory, SplitPartner } from "./splitData";

export type SplitFilter = "all" | "posted" | "joined" | "completed" | "rate";

export function splitStatus(split: SplitHistory) {
  if (split.left) return "Left";
  if (split.completedAt) return "Completed";
  if (["Open", "Full"].includes(split.status) && Date.parse(split.expiresAt) <= Date.now()) return "Expired";
  return split.status;
}

export function needsRating(split: SplitHistory) {
  return split.partners.some((partner) => partner.stars == null);
}

export function canRemoveBuyer(split: SplitHistory, partner: SplitPartner) {
  return split.role === "posted" && !split.completedAt && !partner.left &&
    (split.status === "Open" || split.status === "Full") &&
    split.partners.some((p) => p.id === partner.id && !p.left);
}

export function matchesSplit(split: SplitHistory, filter: SplitFilter = "all") {
  if (filter === "completed") return !!split.completedAt && !split.left;
  if (filter === "rate") return needsRating(split);
  return filter === "all" || split.role === filter;
}

export function splitList(splits: SplitHistory[], filter?: SplitFilter) {
  const date = (s: SplitHistory) => Date.parse(s.left ? s.createdAt : s.completedAt ?? s.createdAt);
  return splits.filter((s) => matchesSplit(s, filter)).sort((a, b) => date(b) - date(a));
}

export function splitDate(value: string) {
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function sharePrice(split: SplitHistory) {
  return split.totalPrice * split.pieces / Math.max(1, split.quantity);
}
