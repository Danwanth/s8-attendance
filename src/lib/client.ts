import type { Changes } from './sync.js'
import type { ClassConfig, Marks } from './types.js'

/** True only for a real JSON API answer (Vite's dev server answers /api with HTML). */
const isJson = (res: Response) => (res.headers.get('content-type') ?? '').includes('application/json')

async function call(path: string, init?: RequestInit): Promise<{ status: number; body: any } | null> {
  try {
    const res = await fetch(path, init)
    if (!isJson(res)) return null
    return { status: res.status, body: await res.json() }
  } catch {
    return null
  }
}

/** null = API unreachable (stay in local mode). */
export const fetchConfig = async (): Promise<{ config: unknown; storage: boolean } | null> => {
  const r = await call('/api/config')
  return r && r.status === 200 ? r.body : null
}

export const fetchMarks = async (pass: string): Promise<Marks | null> => {
  const r = await call('/api/me', { headers: { 'x-passphrase': pass } })
  return r && r.status === 200 ? (r.body.marks as Marks) : null
}

/** Sends edits to be merged on the server. Returns the merged marks, or null if it didn't go through. */
export const saveChanges = async (pass: string, changes: Changes): Promise<Marks | null> => {
  const r = await call('/api/me', {
    method: 'PUT',
    headers: { 'x-passphrase': pass, 'content-type': 'application/json' },
    body: JSON.stringify({ changes }),
  })
  return r && r.status === 200 ? (r.body.marks as Marks) : null
}

export const saveConfig = async (adminKey: string, config: ClassConfig): Promise<{ ok: boolean; error?: string }> => {
  const r = await call('/api/config', {
    method: 'PUT',
    headers: { 'x-admin-key': adminKey, 'content-type': 'application/json' },
    body: JSON.stringify(config),
  })
  if (!r) return { ok: false, error: 'The server is not reachable (local mode).' }
  return r.status === 200 ? { ok: true } : { ok: false, error: r.body?.error ?? 'Could not save.' }
}

export const randomPassphrase = (): string => {
  const words = ['amber', 'cedar', 'delta', 'ember', 'frost', 'gamma', 'harbor', 'indigo', 'jade', 'karma', 'lotus', 'maple', 'nova', 'olive', 'pearl', 'quartz', 'river', 'solar', 'tiger', 'umber', 'violet', 'willow', 'zephyr', 'comet']
  const pick = () => words[crypto.getRandomValues(new Uint32Array(1))[0] % words.length]
  const num = crypto.getRandomValues(new Uint32Array(1))[0] % 9000 + 1000
  return `${pick()}-${pick()}-${pick()}-${num}`
}

export const load = <T,>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(key)
    return v ? (JSON.parse(v) as T) : fallback
  } catch {
    return fallback
  }
}
export const store = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage full or blocked: ignore */
  }
}
