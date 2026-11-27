import { createServerFn } from "@tanstack/react-start";
import { getRequestIP, getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { destinations, interests } from "./model";

const mailInput = z.object({
  email: z.string().trim().email().max(254),
  consent: z.boolean(),
  action: z.enum(["subscribe", "unsubscribe"]),
  interests: z.array(z.enum(interests)).max(interests.length),
  destinations: z.array(z.enum(destinations)).max(destinations.length),
});
export const requestTravelEmail = createServerFn({ method: "POST" })
  .inputValidator((input) => mailInput.parse(input))
  .handler(async ({ data }) => {
    const { sendChallenge } = await import("./mail.server");
    const edgeIp =
      process.env.TRAVEL_TRUST_CLOUDFLARE_IP === "true"
        ? getRequestHeader("cf-connecting-ip")
        : undefined;
    await sendChallenge(data, edgeIp || getRequestIP() || "unknown");
    return { sent: true };
  });

export const confirmTravelEmail = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        token: z.string().regex(/^[a-f0-9]{64}$/),
        action: z.enum(["subscribe", "unsubscribe"]),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { redeem } = await import("./mail.server");
    await redeem(data.token, data.action);
    return { complete: true };
  });
