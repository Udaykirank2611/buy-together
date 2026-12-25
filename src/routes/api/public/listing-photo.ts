import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { galleryInput } from "@/bt/data/galleryInput";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, API-Version, App-Version, App-Platform, App-Env",
  "Cache-Control": "no-store",
};

// The standard JSON API caps requests at 1 MiB. Allow the website's 5 MiB photo
// as base64 with a small allowance for the JSON envelope, including chunked POSTs.
const maxBase64 = Math.ceil((5 * 1024 * 1024) / 3) * 4;
const maxBody = maxBase64 + 1024;
const photo = z.strictObject({
  purpose: z.enum(["split-offer", "standard"]),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  base64: z
    .string()
    .min(4)
    .max(maxBase64)
    .regex(/^[a-zA-Z0-9+/]+={0,2}$/)
    .refine((value) => value.length % 4 === 0),
});
const previewPath = z.templateLiteral([
  z.guid(),
  "/",
  z.guid(),
  ".",
  z.enum(["jpeg", "png", "webp"]),
]);

function fail(status: number, error: string) {
  return Response.json({ error }, { status, headers });
}

async function readPhoto(request: Request) {
  if (Number(request.headers.get("Content-Length")) > maxBody) return null;
  const reader = request.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let size = 0;
  let body = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return body + decoder.decode();
    size += value.byteLength;
    if (size > maxBody) {
      await reader.cancel();
      return null;
    }
    body += decoder.decode(value, { stream: true });
  }
}

async function upload({ request }: { request: Request }) {
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ") || !authorization.slice(7).trim()) {
    return fail(401, "Sign in to upload a photo.");
  }
  if (
    request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json"
  ) {
    return fail(415, "Send a JSON photo upload.");
  }

  let data: z.infer<typeof photo> | z.infer<typeof galleryInput>;
  try {
    const body = await readPhoto(request);
    if (body === null) return fail(413, "Choose a photo up to 5 MB.");
    data = z.union([photo, galleryInput]).parse(JSON.parse(body));
  } catch {
    return fail(400, "Choose a valid JPEG, PNG or WebP photo up to 5 MB.");
  }

  try {
    if ("paths" in data) {
      const { assembleGallery } = await import("@/bt/data/gallery.functions");
      const { path } = await assembleGallery({ headers: { Authorization: authorization }, data });
      return Response.json({ path }, { headers });
    }
    // Server-side calls retain the original request for requireSupabaseAuth.
    // Only the existing moderation handler can register and store these bytes.
    const { approveImageUpload } = await import("@/bt/data/moderation.functions");
    const { path } = await approveImageUpload({
      headers: { Authorization: authorization },
      data: { ...data, bucket: "listing-images" },
    });
    return Response.json({ path }, { headers });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "";
    if (message.startsWith("Unauthorized:")) return fail(401, "Sign in again to upload a photo.");
    switch (message) {
      case "An active account is required to upload a photo.":
        return fail(403, message);
      case "Upload failed. Too many attempts; try again shortly.":
        return fail(429, "Too many uploads. Try again shortly.");
      case "Upload failed. Choose an image under 5 MB.":
        return fail(413, "Choose a photo up to 5 MB.");
      case "Upload failed. The image format is not valid.":
      case "Choose your own uploaded photos.":
      case "Choose photos uploaded for this type of ad.":
      case "Upload failed. This content is not allowed on Dealationship.":
      case "Please choose another photo for this upload.":
        return fail(422, message);
      default:
        return fail(503, "Couldn’t upload your photo. Try again shortly.");
    }
  }
}

async function preview({ request }: { request: Request }) {
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ") || !authorization.slice(7).trim()) {
    return fail(401, "Sign in to preview your photo.");
  }
  const path = new URL(request.url).searchParams.get("path") ?? "";
  if (!previewPath.safeParse(path).success) return fail(400, "Invalid listing photo.");
  try {
    // The web review screen also permits admins. A mobile draft must always
    // belong to the authenticated account, regardless of the caller's role.
    const { authenticateApiRequest } = await import("@/lib/supabase-auth-api.server");
    const actor = await authenticateApiRequest(request);
    if (!actor?.userId) return fail(401, "Sign in again to preview your photo.");
    if (!path.startsWith(actor.userId + "/")) return fail(404, "Image preview unavailable.");
    const { reviewImagePreview } = await import("@/bt/data/offerReview.functions");
    const url = await reviewImagePreview({
      headers: { Authorization: authorization },
      data: { path },
    });
    return Response.json(
      { url },
      { headers: { ...headers, "Cache-Control": "private, no-store" } },
    );
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "";
    if (message.startsWith("Unauthorized:"))
      return fail(401, "Sign in again to preview your photo.");
    if (message === "Image preview unavailable.") return fail(404, message);
    return fail(503, "Image preview unavailable.");
  }
}

export const Route = createFileRoute("/api/public/listing-photo")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers }),
      GET: preview,
      POST: upload,
    },
  },
});
