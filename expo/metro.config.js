const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

// Device builds can supply their own Expo settings. A plain Git checkout
// uses the same two public client values as the marketplace.
const fs = require("node:fs");
const path = require("node:path");
const { parseEnv } = require("node:util");
const sharedEnv = path.resolve(__dirname, "../.env");
if (!process.env.EXPO_PUBLIC_SUPABASE_URL && !process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY && fs.existsSync(sharedEnv)) {
  const shared = parseEnv(fs.readFileSync(sharedEnv, "utf8"));
  if (shared.VITE_SUPABASE_URL && shared.VITE_SUPABASE_PUBLISHABLE_KEY) {
    process.env.EXPO_PUBLIC_SUPABASE_URL = shared.VITE_SUPABASE_URL;
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = shared.VITE_SUPABASE_PUBLISHABLE_KEY;
  }
}

const config = getDefaultConfig(__dirname);

// 3D: self-contained binary glTF models and HDR environment maps ship as assets.
config.resolver.assetExts.push("glb", "hdr");

// three.js runs on WebGPU (components/three, added by the expo-3d skill's install script): every bare `three` import, addons included, gets the WebGPU build.
// Resolved per import, not when Metro starts: an app can lack three, and Metro keeps running when three is installed.
const resolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) =>
  (resolveRequest ?? context.resolveRequest)(context, moduleName === "three" ? "three/webgpu" : moduleName, platform);

// Lovable sandboxes set METRO_CACHE_ROOT to a disk that survives restarts;
// unset (e.g. an exported project), Metro keeps its default tmpdir cache.
if (process.env.METRO_CACHE_ROOT) {
  const crypto = require("crypto");
  const { FileStore } = require("metro-cache");
  const root = process.env.METRO_CACHE_ROOT;
  // The platform invalidates Metro by deleting node_modules/.cache/metro; the
  // marker there names the live generation, so that clear rotates the store.
  const marker = path.join(__dirname, "node_modules", ".cache", "metro", ".metro-cache-root");
  const generationName = /^gen-[0-9a-f]{16}$/;
  try {
    if (!path.isAbsolute(root)) {
      throw new Error(`METRO_CACHE_ROOT must be an absolute path, got ${JSON.stringify(root)}`);
    }
    let generation = "";
    try {
      generation = fs.readFileSync(marker, "utf8").trim();
    } catch {}
    if (!generationName.test(generation)) {
      generation = `gen-${crypto.randomBytes(8).toString("hex")}`;
      fs.mkdirSync(path.dirname(marker), { recursive: true });
      fs.writeFileSync(marker, generation);
    }
    const store = path.join(root, generation);
    fs.mkdirSync(store, { recursive: true });
    // Any project secret can set METRO_CACHE_ROOT, so only directories this
    // block named are ever removed; the root itself is never deleted.
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      if (entry.isDirectory() && generationName.test(entry.name) && entry.name !== generation) {
        fs.rmSync(path.join(root, entry.name), { recursive: true, force: true });
      }
    }
    config.cacheStores = [new FileStore({ root: store })];
  } catch (error) {
    // Fall back to Metro's default store, which the platform's clears handle.
    console.warn(`metro.config.js: persisted cache disabled: ${error.message}`);
  }
}

// inlineRem 16 keeps Tailwind on the 4 pt grid on device (NativeWind defaults to 14, so p-4 would be 14 pt) and matches web.
module.exports = withNativeWind(config, { input: "./global.css", inlineRem: 16 });
