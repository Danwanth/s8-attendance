import { DEFAULT_RULES, SUBJECT_IDS, TIMETABLE } from './data.js'
import type { ClassConfig, DayRule, Marks, Now, PhaseKey, SlotSubject, SubjectCount, SubjectId, Tally } from './types.js'

/* ---------- date helpers (all dates are YYYY-MM-DD, handled in UTC) ---------- */

const dayNumber = (date: string): number => {
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86400000
}

export const addDays = (date: string, n: number): string => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** 0 = Sunday … 6 = Saturday */
export const weekdayOf = (date: string): number => (((dayNumber(date) + 4) % 7) + 7) % 7

export const isValidDate = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && addDays(s, 0) === s

export const eachDate = (from: string, to: string): string[] => {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}

const toMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/** Current date and minutes-of-day in India Standard Time. */
export const nowIST = (at: Date = new Date()): Now => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at)
  const get = (t: string) => parts.find((p) => p.type === t)!.value
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
  }
}

/* ---------- a single day ---------- */

export interface DayPeriod {
  n: number
  subject: SlotSubject
  start: string
  end: string
  /** true when this period actually took place and counts toward attendance */
  held: boolean
}

export interface DayInfo {
  date: string
  weekday: number
  rule: DayRule | undefined
  isDefaultRule: boolean
  note?: string
  periods: DayPeriod[]
  /** Minute of day when the last period ends (0 when there is no timetable) */
  endMinutes: number
}

export const ruleFor = (date: string, cfg: ClassConfig): { rule: DayRule | undefined; isDefault: boolean } => {
  if (Object.hasOwn(cfg.overrides, date)) return { rule: cfg.overrides[date], isDefault: false }
  return { rule: DEFAULT_RULES[date], isDefault: true }
}

export const getDay = (date: string, cfg: ClassConfig): DayInfo => {
  const weekday = weekdayOf(date)
  const { rule, isDefault } = ruleFor(date, cfg)
  const inSemester = date >= cfg.semStart && date <= cfg.semEnd
  const follow = rule?.follow ?? weekday
  const slots = inSemester ? (TIMETABLE[follow] ?? []) : []
  const periods: DayPeriod[] = slots.map((s) => {
    const off = rule?.off === 'all' || (Array.isArray(rule?.off) && rule.off.includes(s.n))
    const subject = rule?.subjects?.[s.n] ?? s.subject
    return { n: s.n, subject, start: s.start, end: s.end, held: !off && subject !== 'ACT' }
  })
  const endMinutes = periods.length ? Math.max(...periods.map((p) => toMinutes(p.end))) : 0
  return { date, weekday, rule, isDefaultRule: isDefault, note: rule?.note, periods, endMinutes }
}

/** A day counts once its last period has ended (IST). */
export const isDayComplete = (day: DayInfo, now: Now): boolean =>
  day.date < now.date || (day.date === now.date && day.endMinutes > 0 && now.minutes >= day.endMinutes)

export const phaseOf = (date: string, cfg: ClassConfig): PhaseKey => (date <= cfg.internal1End ? 'p1' : 'p2')

/* ---------- tallies ---------- */

const emptyTally = (): Tally =>
  Object.fromEntries(SUBJECT_IDS.map((id) => [id, { held: 0, absent: 0, dl: 0 }])) as Tally

export interface Summary {
  p1: Tally
  p2: Tally
  total: Tally
  /** periods still to come until semEnd, by phase (never includes adjustments or marks) */
  remaining: { p1: Record<SubjectId, number>; p2: Record<SubjectId, number> }
  completedDays: number
}

const zeroCounts = (): Record<SubjectId, number> =>
  Object.fromEntries(SUBJECT_IDS.map((id) => [id, 0])) as Record<SubjectId, number>

export const summarize = (cfg: ClassConfig, marks: Marks, now: Now): Summary => {
  const p1 = emptyTally()
  const p2 = emptyTally()
  const remaining = { p1: zeroCounts(), p2: zeroCounts() }
  let completedDays = 0

  for (const date of eachDate(cfg.semStart, cfg.semEnd)) {
    const day = getDay(date, cfg)
    const phase = phaseOf(date, cfg)
    const tally = phase === 'p1' ? p1 : p2
    const complete = isDayComplete(day, now)
    if (complete && day.periods.some((p) => p.held)) completedDays++
    for (const p of day.periods) {
      if (!p.held || p.subject === 'ACT') continue
      if (complete) {
        const row = tally[p.subject]
        row.held++
        const mark = marks[date]?.[p.n]
        if (mark === 'A') row.absent++
        else if (mark === 'DL') row.dl++
      } else {
        remaining[phase][p.subject]++
      }
    }
  }

  for (const phase of ['p1', 'p2'] as const) {
    const tally = phase === 'p1' ? p1 : p2
    for (const id of SUBJECT_IDS) {
      tally[id].held = Math.max(0, tally[id].held + (cfg.adjust[phase][id] ?? 0))
    }
  }

  const total = emptyTally()
  for (const id of SUBJECT_IDS) {
    total[id] = {
      held: p1[id].held + p2[id].held,
      absent: p1[id].absent + p2[id].absent,
      dl: p1[id].dl + p2[id].dl,
    }
  }
  return { p1, p2, total, remaining, completedDays }
}

/** Days in the semester with at least one counted period under the current config. */
export const instructionalDays = (cfg: ClassConfig): number =>
  eachDate(cfg.semStart, cfg.semEnd).filter((d) => getDay(d, cfg).periods.some((p) => p.held)).length

/* ---------- percentages ---------- */

export interface Stat {
  held: number
  attended: number
  absent: number
  dl: number
  pct: number | null
  ok: boolean | null
  /** how many more periods can be missed and still reach the target (negative = already out of reach) */
  canMiss: number
  /** periods still to come in this window */
  remaining: number
}

export const needed = (total: number, target: number): number => Math.ceil((target * total) / 100 - 1e-9)

export const makeStat = (c: SubjectCount, target: number, remaining = 0): Stat => {
  const attended = Math.max(0, c.held - c.absent)
  const pct = c.held > 0 ? (attended / c.held) * 100 : null
  const ok = c.held > 0 ? attended * 100 >= target * c.held : null
  const canMiss = attended + remaining - needed(c.held + remaining, target)
  return { held: c.held, attended, absent: c.absent, dl: c.dl, pct, ok, canMiss, remaining }
}
