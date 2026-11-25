import { z } from "zod";
import { phoneSchema } from "../auth/validation";
import type { Group } from "./types";

export type CarEditFields = Pick<
  Group,
  | "title"
  | "brand"
  | "variant"
  | "fuel"
  | "transmission"
  | "city"
  | "area"
  | "description"
  | "budget"
  | "targetDiscount"
> & { image?: string };

export function normalizeCarPhone(raw: string): string {
  const input = raw.replace(/[\s()-]/g, "");
  const parsed = phoneSchema.safeParse(/^\d{10}$/.test(input) ? "+91" + input : input);
  if (!parsed.success)
    throw new Error(
      "Enter a 10-digit Indian phone number or include the international country code.",
    );
  return parsed.data;
}

const requiredText = z.string().trim().min(1, "Enter the model, brand and city.");
const text = z.string().trim();
export const carEditLimits = {
  title: 200,
  brand: 100,
  city: 100,
  variant: 100,
  fuel: 50,
  transmission: 50,
  area: 200,
  description: 6000,
  budget: 1e12,
} as const;
const editableFields = z
  .object({
    title: requiredText.max(carEditLimits.title),
    brand: requiredText.max(carEditLimits.brand),
    city: requiredText.max(carEditLimits.city),
    variant: text.max(carEditLimits.variant),
    fuel: text.max(carEditLimits.fuel),
    transmission: text.max(carEditLimits.transmission),
    area: text.max(carEditLimits.area),
    description: text.max(carEditLimits.description),
    budget: z.number().positive("The budget must be greater than zero.").max(carEditLimits.budget),
    targetDiscount: z.number().nonnegative("The target discount cannot be negative."),
    image: z.string().max(3_000_000).optional(),
  })
  .refine(
    (fields) => fields.targetDiscount <= fields.budget,
    "The target discount cannot exceed the budget.",
  );

export function validatedCarFields(input: unknown): CarEditFields {
  const result = editableFields.safeParse(input);
  if (!result.success) throw new Error(result.error.issues[0].message);
  return result.data;
}
