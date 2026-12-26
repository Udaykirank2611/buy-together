// Vehicle listing photos are public. Split uploads use the separate private review pipeline.
import { createClient } from "npm:@supabase/supabase-js@2.120.1"

const url = Deno.env.get("SUPABASE_URL")!
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}
const maxBytes = 5 * 1024 * 1024
const bucket = "vehicle-images"
function result(status: number, data: Record<string, string>) {
  return Response.json(data, { status, headers })
}

function mime(bytes: Uint8Array) {
  const prefix = (offset: number, length: number) => String.fromCharCode(...bytes.slice(offset, offset + length))
  if (bytes.length < 16) return
  if (prefix(0, 4) === "RIFF" && prefix(8, 4) === "WEBP") return "image/webp"
  if (bytes[0] === 137 && prefix(1, 7) === "PNG\r\n\x1a\n") return "image/png"
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg"
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers })
  if (req.method !== "POST") return result(405, { error: "POST required" })
  const authorization = req.headers.get("authorization") || ""
  if (!authorization.startsWith("Bearer ")) return result(401, { error: "Sign in first" })
  const auth = { persistSession: false, autoRefreshToken: false }
  const client = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    auth, global: { headers: { Authorization: authorization } },
  })
  const { data: { user }, error } = await client.auth.getUser(authorization.slice(7))
  if (error || !user) return result(401, { error: "Sign in again" })
  const { data: admin } = await client.rpc("is_admin")
  if (admin !== true) return result(403, { error: "Only admins can upload vehicle photos" })
  if (Number(req.headers.get("content-length")) > 7000000) return result(413, { error: "Photo too large" })
  let bytes: Uint8Array
  try {
    const { base64 } = await req.json()
    if (typeof base64 !== "string" || base64.length > Math.ceil(maxBytes / 3) * 4) throw Error()
    bytes = Uint8Array.from(atob(base64), s => s.charCodeAt(0))
  } catch {
    return result(400, { error: "Invalid photo" })
  }
  const contentType = mime(bytes)
  if (!contentType || bytes.length > maxBytes) return result(400, { error: "Use JPEG, PNG or WebP up to 5 MB" })
  const storage = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth }).storage.from(bucket)
  const path = user.id + "/" + crypto.randomUUID() + "." + contentType.split("/")[1]
  const uploaded = await storage.upload(path, bytes, { contentType, cacheControl: "31536000", upsert: false })
  if (uploaded.error) return result(500, { error: "Vehicle upload failed" })
  return result(200, { url: storage.getPublicUrl(path).data.publicUrl })
})
