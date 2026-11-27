import { cities } from "../data/domain";
import type { RoomFilters } from "./api";

export function roomQueryFromText(query: string): RoomFilters {
  let words = query.trim();
  const filters: RoomFilters = {};
  const money = words.match(
    /\b(?:under|below|up to|upto|max(?:imum)?)\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)\s*(k\b)?/i,
  );
  if (money) {
    const amount = Math.round(Number(money[1].replaceAll(",", "")) * (money[2] ? 100000 : 100));
    if (Number.isSafeInteger(amount)) filters.maxRent = amount;
    words = words.replace(money[0], " ");
  }
  const gender = words.match(/\b(female|male)\b/i);
  if (gender) {
    filters.gender = gender[1].toLowerCase() === "female" ? "Female" : "Male";
    words = words.replace(gender[0], " ");
  }
  const config = words.match(/\b([1-4])\s*bhk\b/i);
  if (config) {
    filters.bhk = config[1] + "BHK";
    words = words.replace(config[0], " ");
  }
  const kind = words.match(/\b(private|shared)\b/i);
  if (kind) {
    filters.roomType = kind[1].toLowerCase() === "private" ? "Private" : "Shared";
    words = words.replace(kind[0], " ");
  }
  for (const city of cities) {
    const cityWord = new RegExp("\\b" + city + "\\b", "i");
    if (cityWord.test(words)) {
      filters.city = city;
      words = words.replace(cityWord, " ");
      break;
    }
  }
  words = words
    .replace(
      /\b(room[- ]?sharing|roommates?|flatmates?|rooms?|flats?|accommodations?|find|wanted|sharing|near|in|at|a|an|me|for|looking|with|the)\b/gi,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
  if (words) filters.q = words;
  return filters;
}
export const travelQuery = (query: string) =>
  /\b(travel(?:ling)?|tour(?:s|ism|ist)?|trip(?:s)?|vacation|holiday|weekend getaway|itinerary)\b/i.test(
    query,
  );
