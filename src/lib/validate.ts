import { SUBJECT_IDS } from './data.js'
import { isValidDate } from './engine.js'
import type { Changes } from './sync.js'
import type { ClassConfig, DayRule, Marks, SlotSubject } from './types.js'

export const WINDOW_START = '2026-11-01'
export const WINDOW_END = '2027-06-30'

const inWindow = (d: unknown): d is string =>
  typeof d === 'string' && isValidDate(d) && d >= WINDOW_START && d <= WINDOW_END

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

const SLOT_SUBJECTS: string[] = [...SUBJECT_IDS, 'ACT']

/** Returns a cleaned config, or null if the payload is not acceptable. Never trusts extra fields. */
export const cleanConfig = (raw: unknown): ClassConfig | null => {
  if (!isObj(raw)) return null
  const { semStart, semEnd, internal1Start, internal1End } = raw
  if (![semStart, semEnd, internal1Start, internal1End].every(inWindow)) return null
  if ((semStart as string) > (semEnd as string)) return null
  if ((internal1Start as string) > (internal1End as string)) return null

  const overrides: Record<string, DayRule> = {}
  if (!isObj(raw.overrides)) return null
  const entries = Object.entries(raw.overrides)
  if (entries.length > 400) return null
  for (const [date, r] of entries) {
    if (!inWindow(date) || !isObj(r)) return null
    const rule: DayRule = {}
    if (r.off !== undefined) {
      if (r.off === 'all') rule.off = 'all'
      else if (Array.isArray(r.off) && r.off.length <= 8 && r.off.every((n) => Number.isInteger(n) && n >= 1 && n <= 6)) {
        rule.off = [...new Set(r.off as number[])].sort()
      } else return null
    }
    if (r.follow !== undefined) {
      if (!Number.isInteger(r.follow) || (r.follow as number) < 1 || (r.follow as number) > 5) return null
      rule.follow = r.follow as number
    }
    if (r.subjects !== undefined) {
      if (!isObj(r.subjects)) return null
      const subs: Record<number, SlotSubject> = {}
      for (const [k, v] of Object.entries(r.subjects)) {
        const n = Number(k)
        if (!Number.isInteger(n) || n < 1 || n > 6 || typeof v !== 'string' || !SLOT_SUBJECTS.includes(v)) return null
        subs[n] = v as SlotSubject
      }
      rule.subjects = subs
    }
    if (r.note !== undefined) {
      if (typeof r.note !== 'string' || r.note.length > 80) return null
      rule.note = r.note
    }
    overrides[date] = rule
  }

  const adjust: ClassConfig['adjust'] = { p1: {}, p2: {} }
  if (!isObj(raw.adjust)) return null
  for (const phase of ['p1', 'p2'] as const) {
    const src = raw.adjust[phase]
    if (src === undefined) continue
    if (!isObj(src)) return null
    for (const [id, v] of Object.entries(src)) {
      if (!(SUBJECT_IDS as string[]).includes(id) || !Number.isInteger(v) || Math.abs(v as number) > 300) return null
      if (v !== 0) adjust[phase][id as keyof typeof adjust.p1] = v as number
    }
  }

  return {
    semStart: semStart as string,
    semEnd: semEnd as string,
    internal1Start: internal1Start as string,
    internal1End: internal1End as string,
    overrides,
    adjust,
  }
}

/** Validates a batch of edits ("YYYY-MM-DD:period" -> 'A' | 'DL' | null). */
export const cleanChanges = (raw: unknown): Changes | null => {
  if (!isObj(raw)) return null
  const entries = Object.entries(raw)
  if (entries.length > 1000) return null
  const out: Changes = {}
  for (const [key, mark] of entries) {
    const m = /^(\d{4}-\d{2}-\d{2}):([1-6])$/.exec(key)
    if (!m || !inWindow(m[1])) return null
    if (mark !== 'A' && mark !== 'DL' && mark !== null) return null
    out[key] = mark
  }
  return out
}

export const cleanMarks = (raw: unknown): Marks | null => {
  if (!isObj(raw)) return null
  const out: Marks = {}
  let count = 0
  for (const [date, periods] of Object.entries(raw)) {
    if (!inWindow(date) || !isObj(periods)) return null
    const row: Marks[string] = {}
    for (const [n, mark] of Object.entries(periods)) {
      const num = Number(n)
      if (!Number.isInteger(num) || num < 1 || num > 6) return null
      if (mark !== 'A' && mark !== 'DL') return null
      row[n] = mark
      if (++count > 1000) return null
    }
    if (Object.keys(row).length) out[date] = row
  }
  return out
}
