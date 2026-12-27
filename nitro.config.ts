import { images } from "./vercel.json";

// The existing Nitro adapter emits the Build Output API manifest itself.
// Keep its image allowlist identical to the one used by Vercel's build.
export default {
  vercel: { config: { version: 3, images: { ...images, domains: [] } } },
};
