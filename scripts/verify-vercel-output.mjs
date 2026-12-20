import { existsSync, readFileSync } from "node:fs";
import { resolve, sep } from "node:path";

// Runs only in deployment CI, never in the app's server/client import graph.
const output = resolve(process.argv[2] || ".vercel/output");
function fail(message) {
  console.error(`[Vercel deployment] ${message}`);
  process.exit(1);
}
const configPath = resolve(output, "config.json");
if (!existsSync(configPath))
  fail(
    "Missing Build Output API config. Build with the Nitro vercel preset, not a static Vite output.",
  );
const config = JSON.parse(readFileSync(configPath, "utf8"));
if (config.version !== 3 || !Array.isArray(config.routes))
  fail("Expected Build Output API version 3 with server routing.");

for (const path of [
  "/api/public/media/listing-images/72412cc6-7d74-4e6f-a231-07449f9589d1/d81e3b63-ccc9-4fdd-9f4f-6e3af4e1589f.jpeg",
  "/_serverFn/deployment-check",
  "/auth/callback",
]) {
  const route = config.routes.find(
    (rule) =>
      typeof rule.src === "string" && !rule.continue && new RegExp(`^(?:${rule.src})$`).test(path),
  );
  if (
    !route ||
    typeof route.dest !== "string" ||
    route.dest.includes("$") ||
    route.dest.includes("://")
  )
    fail(`${path} does not route to the local server function.`);
  const destination = route.dest.split("?")[0].replace(/^\//, "");
  const functionDir = resolve(output, "functions", `${destination}.func`);
  const functionConfigPath = resolve(functionDir, ".vc-config.json");
  if (
    !functionDir.startsWith(resolve(output, "functions") + sep) ||
    !existsSync(functionConfigPath)
  )
    fail(`${path} points to a missing server function.`);
  const functionConfig = JSON.parse(readFileSync(functionConfigPath, "utf8"));
  if (
    typeof functionConfig.handler !== "string" ||
    !existsSync(resolve(functionDir, functionConfig.handler))
  )
    fail("Server function entry is missing. Do not deploy only dist/client or static assets.");
}
console.log(
  "[Vercel deployment] Full-stack output verified: media, server functions, and OAuth callback route to an emitted server entry.",
);
