import { createHash, timingSafeEqual } from 'node:crypto'
import { Redis } from '@upstash/redis'

let client: Redis | null | undefined

/** Vercel's Upstash integration injects either KV_REST_API_* or UPSTASH_REDIS_REST_*. */
export const redis = (): Redis | null => {
  if (client !== undefined) return client
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN
  client = url && token ? new Redis({ url, token }) : null
  return client
}

const sha256 = (s: string): Buffer => createHash('sha256').update(s).digest()

export const MIN_PASSPHRASE = 10

export const userKey = (passphrase: string): string => `u:${sha256(`attendance-v1:${passphrase}`).toString('hex')}`

export const CONFIG_KEY = 'class:s8csb'

/** Constant-time check against the ADMIN_PASSPHRASE environment variable. */
export const isAdmin = (given: string | null): boolean => {
  const secret = process.env.ADMIN_PASSPHRASE
  if (!secret || secret.length < 8 || !given) return false
  return timingSafeEqual(sha256(given), sha256(secret))
}

export const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })

/** Reads a JSON body, refusing anything larger than maxBytes. */
export const readJson = async (req: Request, maxBytes = 60_000): Promise<unknown> => {
  const text = await req.text()
  if (text.length > maxBytes) throw new Error('too large')
  return JSON.parse(text)
}

/** Very small per-IP limiter used for passphrase guessing. Returns true if the call is allowed. */
export const allow = async (req: Request, bucket: string, max: number, windowSec: number): Promise<boolean> => {
  const r = redis()
  if (!r) return true
  const ip = (req.headers.get('x-forwarded-for') ?? 'unknown').split(',')[0].trim()
  const key = `rl:${bucket}:${ip}`
  const n = await r.incr(key)
  if (n === 1) await r.expire(key, windowSec)
  return n <= max
}
