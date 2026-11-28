import { createFileRoute } from "@tanstack/react-router";
import { isPublicImagePath, mediaFailure, servePublicImage } from "@/lib/media-response";

export const Route = createFileRoute("/api/public/media/$bucket/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const path = params._splat || "";
        if (!isPublicImagePath(params.bucket, path)) return mediaFailure(404, "invalid-path");

        // Runtime secrets are separate from browser settings and Lovable secrets.
        // Read inside the handler; never echo values or put them in VITE_*.
        const missing = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].filter(
          (name) => !process.env[name],
        );
        if (missing.length) {
          console.error(`[Media] Missing server environment variable(s): ${missing.join(", ")}.`);
          return mediaFailure(503, "configuration");
        }

        // These two buckets contain only public-intended, pre-moderated images.
        // Private message attachments are deliberately not available here.
        return servePublicImage(params.bucket, path, async (bucket, imagePath) => {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          return supabaseAdmin.storage.from(bucket).download(imagePath);
        });
      },
    },
  },
});
