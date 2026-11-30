import { cleanMarks } from '../src/lib/validate.js'
import { MIN_PASSPHRASE, allow, json, readJson, redis, userKey } from './_lib/store.js'

/** Personal attendance marks, keyed by a hash of the user's passphrase. Never touches class config. */
const passphraseOf = (req: Request): string | null => {
  const p = req.headers.get('x-passphrase')
  return p && p.length >= MIN_PASSPHRASE && p.length <= 100 ? p : null
}

export async function GET(req: Request): Promise<Response> {
  const r = redis()
  if (!r) return json({ error: 'Storage is not connected yet.' }, 503)
  const p = passphraseOf(req)
  if (!p) return json({ error: `Passphrase must be at least ${MIN_PASSPHRASE} characters.` }, 400)
  if (!(await allow(req, 'me', 120, 900))) return json({ error: 'Too many requests.' }, 429)
  const marks = (await r.get(userKey(p))) ?? {}
  return json({ marks })
}

export async function PUT(req: Request): Promise<Response> {
  const r = redis()
  if (!r) return json({ error: 'Storage is not connected yet.' }, 503)
  const p = passphraseOf(req)
  if (!p) return json({ error: `Passphrase must be at least ${MIN_PASSPHRASE} characters.` }, 400)
  if (!(await allow(req, 'me', 120, 900))) return json({ error: 'Too many requests.' }, 429)

  let body: unknown
  try {
    body = await readJson(req)
  } catch {
    return json({ error: 'Bad request.' }, 400)
  }
  const marks = cleanMarks((body as { marks?: unknown } | null)?.marks)
  if (!marks) return json({ error: 'Invalid data.' }, 400)
  await r.set(userKey(p), marks)
  return json({ ok: true })
}
