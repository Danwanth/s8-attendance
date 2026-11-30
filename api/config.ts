import { cleanConfig } from '../src/lib/validate.js'
import { CONFIG_KEY, allow, isAdmin, json, readJson, redis } from './_lib/store.js'

/** GET: public class-wide config (holidays, tally adjustments, phase dates). PUT: admin only. */
export async function GET(): Promise<Response> {
  const r = redis()
  if (!r) return json({ config: null, storage: false })
  const stored = await r.get(CONFIG_KEY)
  return json({ config: stored ?? null, storage: true })
}

export async function PUT(req: Request): Promise<Response> {
  const r = redis()
  if (!r) return json({ error: 'Storage is not connected yet.' }, 503)
  if (!(await allow(req, 'admin', 15, 900))) return json({ error: 'Too many attempts. Try again later.' }, 429)
  if (!isAdmin(req.headers.get('x-admin-key'))) return json({ error: 'Wrong admin passphrase.' }, 401)

  let body: unknown
  try {
    body = await readJson(req, 120_000)
  } catch {
    return json({ error: 'Bad request.' }, 400)
  }
  const config = cleanConfig(body)
  if (!config) return json({ error: 'Invalid configuration.' }, 400)
  await r.set(CONFIG_KEY, config)
  return json({ ok: true, config })
}
