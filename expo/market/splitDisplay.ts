import type { SplitHistory } from "./splitData";

export type SplitFilter = "all" | "posted" | "joined" | "completed" | "rate";

export function splitStatus(split: SplitHistory) {
  if (split.completedAt) return "Completed";
  if (["Open", "Full"].includes(split.status) && Date.parse(split.expiresAt) <= Date.now()) return "Expired";
  return split.status;
}

export function needsRating(split: SplitHistory) {
  return !!split.completedAt && split.partners.some((partner) => !partner.stars);
}

export function matchesSplit(split: SplitHistory, filter: SplitFilter = "all") {
  if (filter === "completed") return !!split.completedAt;
  if (filter === "rate") return needsRating(split);
  return filter === "all" || split.role === filter;
}

export function splitList(splits: SplitHistory[], filter?: SplitFilter) {
  const date = (s: SplitHistory) => Date.parse(s.completedAt ?? s.createdAt);
  return splits.filter((s) => matchesSplit(s, filter)).sort((a, b) => date(b) - date(a));
}

export function splitDate(value: string) {
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function sharePrice(split: SplitHistory) {
  return split.totalPrice * split.pieces / Math.max(1, split.quantity);
}
