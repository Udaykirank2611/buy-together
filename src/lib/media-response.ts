const publicImageBuckets = new Set(["listing-images", "avatars"]);
const approvedPath = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(?:jpeg|png|webp)$/i;

type Download = (
  bucket: string,
  path: string,
) => Promise<{
  data: Blob | null;
  error: unknown;
}>;

export function isPublicImagePath(bucket: string, path: string) {
  return publicImageBuckets.has(bucket) && approvedPath.test(path);
}

export function mediaFailure(status: number, reason: string) {
  return new Response(status === 404 ? "Image not found." : "Image temporarily unavailable.", {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Dealationship-Media": reason,
    },
  });
}

export async function servePublicImage(bucket: string, path: string, download: Download, mayPublish?: (bucket: string, path: string) => Promise<boolean>) {
  if (!isPublicImagePath(bucket, path)) return mediaFailure(404, "invalid-path");
  try {
    if (mayPublish && !(await mayPublish(bucket, path))) return mediaFailure(404, "pending-review");
    const { data, error } = await download(bucket, path);
    if (error || !data || !data.type.startsWith("image/")) return mediaFailure(404, "not-found");
    return new Response(data, {
      headers: {
        "Content-Type": data.type,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "X-Dealationship-Media": "ok",
      },
    });
  } catch {
    // Never log credentials, object paths, or raw provider responses.
    console.error(
      "[Media] Image delivery failed. Check server configuration and storage connectivity.",
    );
    return mediaFailure(503, "unavailable");
  }
}
