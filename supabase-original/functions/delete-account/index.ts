import { http, publicClient, serviceClient } from '../_shared/http.ts'

Deno.serve(async (req) => {
  const { early, json } = http(req)
  if (early) return early
  try {
    const token = req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1]
    if (!token) return json(401, { error: 'Sign in to delete your account.' })
    const {
      data: { user },
      error,
    } = await publicClient().auth.getUser(token)
    if (error || !user)
      return json(401, { error: 'A valid account session is required.' })
    const admin = serviceClient()
    for (;;) {
      const { data: files, error } = await admin.rpc('account_owned_objects', {
        p_user: user.id,
      })
      if (error) throw error
      if (!files?.length) break
      const paths = new Map<string, string[]>()
      for (const item of files as { bucket: string; path: string }[])
        paths.set(item.bucket, [...(paths.get(item.bucket) || []), item.path])
      for (const [bucket, objects] of paths) {
        const { error } = await admin.storage.from(bucket).remove(objects)
        if (error) throw error
      }
    }
    const deleted = await admin.auth.admin.deleteUser(user.id)
    if (deleted.error) throw deleted.error
    return json(200, { deleted: true })
  } catch {
    return json(503, {
      error:
        'Account deletion could not finish. Retry to complete the request.',
    })
  }
})
