import { applyChanges } from '../src/lib/sync.js'
import { cleanChanges, cleanMarks } from '../src/lib/validate.js'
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
  const b = (body ?? {}) as { changes?: unknown; marks?: unknown }
  const key = userKey(p)

  // Current clients send only their edits, merged into what is stored,
  // so a device holding an older copy can't overwrite another device's marks.
  if (b.changes !== undefined) {
    const changes = cleanChanges(b.changes)
    if (!changes) return json({ error: 'Invalid data.' }, 400)
    const stored = cleanMarks((await r.get(key)) ?? {}) ?? {}
    const marks = cleanMarks(applyChanges(stored, changes))
    if (!marks) return json({ error: 'Too many marks.' }, 400)
    await r.set(key, marks)
    return json({ ok: true, marks })
  }

  // Older open tabs still send the whole object until they reload.
  const marks = cleanMarks(b.marks)
  if (!marks) return json({ error: 'Invalid data.' }, 400)
  await r.set(key, marks)
  return json({ ok: true, marks })
}
