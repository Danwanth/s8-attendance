import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG } from './data.js'
import { getDay, instructionalDays, makeStat, nowIST, summarize, weekdayOf } from './engine.js'
import type { ClassConfig } from './types.js'

const cfg = (over: Partial<ClassConfig> = {}): ClassConfig => ({ ...DEFAULT_CONFIG, ...over })
const AFTER = { date: '2027-03-10', minutes: 0 } // whole semester complete

describe('dates', () => {
  it('computes weekdays', () => {
    expect(weekdayOf('2026-11-30')).toBe(1) // Monday
    expect(weekdayOf('2027-01-26')).toBe(2) // Tuesday
    expect(weekdayOf('2027-02-27')).toBe(6) // Saturday
  })
  it('reads IST regardless of machine zone', () => {
    // 2026-11-30 19:00 UTC is 00:30 on 1 Dec in IST
    expect(nowIST(new Date('2026-11-30T19:00:00Z'))).toEqual({ date: '2026-12-01', minutes: 30 })
  })
})

describe('a normal week', () => {
  it('counts the weekly timetable and excludes Activity', () => {
    const week = { ...DEFAULT_CONFIG, semEnd: '2026-12-04' } // 30 Nov – 4 Dec, no holidays
    const s = summarize(week, {}, AFTER)
    expect(s.total.E5.held).toBe(3)
    expect(s.total.E6.held).toBe(3)
    expect(s.total.OE.held).toBe(3)
    expect(s.total.PRJ.held).toBe(14) // Mon 1 + Tue 4 + Wed 3 + Thu 4 + Fri 2
    expect(s.total.PRJ.held + s.total.E5.held + s.total.E6.held + s.total.OE.held).toBe(23) // Activity excluded
  })
})

describe('when a day counts', () => {
  it('Monday counts only after 16:15', () => {
    const c = { ...DEFAULT_CONFIG, semEnd: '2026-11-30' }
    expect(summarize(c, {}, { date: '2026-11-30', minutes: 16 * 60 + 14 }).total.E5.held).toBe(0)
    expect(summarize(c, {}, { date: '2026-11-30', minutes: 16 * 60 + 15 }).total.E5.held).toBe(2)
  })
  it('Friday counts after 12:30', () => {
    const c = { ...DEFAULT_CONFIG, semStart: '2026-12-04', semEnd: '2026-12-04' }
    expect(summarize(c, {}, { date: '2026-12-04', minutes: 12 * 60 + 29 }).total.E6.held).toBe(0)
    expect(summarize(c, {}, { date: '2026-12-04', minutes: 12 * 60 + 30 }).total.E6.held).toBe(1)
  })
})

describe('holidays and admin overrides', () => {
  it('skips a default full-day holiday', () => {
    expect(getDay('2027-01-26', cfg()).periods.every((p) => !p.held)).toBe(true)
  })
  it('skips only the afternoon on a half-day', () => {
    const d = getDay('2026-12-16', cfg())
    expect(d.periods.find((p) => p.n === 6)?.held).toBe(false)
    expect(d.periods.filter((p) => p.n !== 6).every((p) => p.held)).toBe(true)
  })
  it('admin can turn a default holiday back into a working day', () => {
    const c = cfg({ overrides: { '2027-01-26': {} } })
    expect(getDay('2027-01-26', c).periods.every((p) => p.held)).toBe(true)
  })
  it('admin can switch off specific periods only', () => {
    const c = cfg({ overrides: { '2026-12-01': { off: [1, 2] } } })
    const d = getDay('2026-12-01', c)
    expect(d.periods.filter((p) => !p.held).map((p) => p.n)).toEqual([1, 2])
  })
  it('deleting the override reverts to the default', () => {
    expect(getDay('2027-01-26', cfg({ overrides: {} })).periods.some((p) => p.held)).toBe(false)
  })
  it('a make-up Saturday follows another weekday', () => {
    const c = cfg({ overrides: { '2027-02-06': { follow: 1 } } })
    expect(getDay('2027-02-06', c).periods).toHaveLength(5)
  })
  it('weekends have no periods', () => {
    expect(getDay('2026-12-05', cfg()).periods).toHaveLength(0)
  })
})

describe('phases and marks', () => {
  it('phase 1 ends with the first internal; phase 2 starts after it', () => {
    // 22 Jan (exam, off by default) -> open it, plus 25 Jan (Monday, after internals)
    const c = cfg({ overrides: { '2027-01-22': {} }, semStart: '2027-01-22', semEnd: '2027-01-25' })
    const s = summarize(c, {}, AFTER)
    expect(s.p1.PRJ.held).toBe(2) // Fri 22 Jan: Project in P2 and P3 (P1 is E6)
    expect(s.p1.E6.held).toBe(1)
    expect(s.p2.E5.held).toBe(2) // Mon 25 Jan
    expect(s.p1.E5.held).toBe(0)
  })
  it('absence and duty leave: DL counts as attended', () => {
    const c = { ...DEFAULT_CONFIG, semEnd: '2026-11-30' } // just Monday
    const s = summarize(c, { '2026-11-30': { 1: 'A', 4: 'DL' } }, AFTER)
    expect(s.total.E5).toEqual({ held: 2, absent: 1, dl: 1 })
    const st = makeStat(s.total.E5, 75)
    expect(st.attended).toBe(1)
    expect(st.pct).toBe(50)
  })
  it('ignores marks on periods that were not held', () => {
    const s = summarize(cfg(), { '2027-01-26': { 1: 'A', 2: 'A' } }, AFTER)
    const clean = summarize(cfg(), {}, AFTER)
    expect(s.total).toEqual(clean.total)
  })
  it('applies admin tally adjustments per phase', () => {
    const c = cfg({ semEnd: '2026-11-30', adjust: { p1: { E5: 3 }, p2: {} } })
    expect(summarize(c, {}, AFTER).total.E5.held).toBe(5)
  })
})

describe('stats', () => {
  it('matches the 4-periods / 2-attended = 50% example', () => {
    const st = makeStat({ held: 4, absent: 2, dl: 0 }, 80)
    expect(st.pct).toBe(50)
    expect(st.ok).toBe(false)
  })
  it('exactly on target passes', () => {
    expect(makeStat({ held: 20, absent: 5, dl: 0 }, 75).ok).toBe(true)
    expect(makeStat({ held: 5, absent: 1, dl: 0 }, 80).ok).toBe(true)
  })
  it('can-miss accounts for remaining periods', () => {
    // 10 held, 0 absent, 10 left: need 15 of 20 -> may miss 5
    expect(makeStat({ held: 10, absent: 0, dl: 0 }, 75, 10).canMiss).toBe(5)
  })
})

describe('default calendar sanity', () => {
  it('reports instructional days for comparison with the PDF (55)', () => {
    const n = instructionalDays(DEFAULT_CONFIG)
    console.log('default instructional days:', n)
    expect(n).toBeGreaterThan(50)
    expect(n).toBeLessThan(60)
  })
})
