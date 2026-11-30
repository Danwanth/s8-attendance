import type { ClassConfig, DayRule, SlotSubject, Slot, SubjectId } from './types.js'

export const SUBJECTS: { id: SubjectId; name: string; short: string }[] = [
  { id: 'E5', name: 'Elective 5 (EC/Cloud)', short: 'Elective 5' },
  { id: 'E6', name: 'Elective 6', short: 'Elective 6' },
  { id: 'OE', name: 'Open Elective', short: 'Open Elective' },
  { id: 'PRJ', name: 'Project (incl. Mini Project, VAP)', short: 'Project' },
]

export const SUBJECT_IDS = SUBJECTS.map((s) => s.id)

export const subjectName = (id: SlotSubject): string =>
  id === 'ACT' ? 'Activity' : (SUBJECTS.find((s) => s.id === id)?.short ?? id)

const MT = {
  1: ['08:30', '09:35'],
  2: ['09:35', '10:40'],
  3: ['11:00', '12:00'],
  4: ['12:00', '13:00'],
  6: ['14:15', '16:15'],
} as const
const FR = {
  1: ['08:30', '09:30'],
  2: ['09:30', '10:30'],
  3: ['10:40', '11:35'],
  4: ['11:35', '12:30'],
} as const

const mt = (n: keyof typeof MT, subject: SlotSubject): Slot => ({ n, subject, start: MT[n][0], end: MT[n][1] })
const fr = (n: keyof typeof FR, subject: SlotSubject): Slot => ({ n, subject, start: FR[n][0], end: FR[n][1] })

/** Weekday 1 = Monday … 5 = Friday. Mini Project and VAP periods count as Project. */
export const TIMETABLE: Record<number, Slot[]> = {
  1: [mt(1, 'E5'), mt(2, 'OE'), mt(3, 'E6'), mt(4, 'E5'), mt(6, 'PRJ')],
  2: [mt(1, 'PRJ'), mt(2, 'PRJ'), mt(3, 'PRJ'), mt(4, 'E5'), mt(6, 'PRJ')],
  3: [mt(1, 'PRJ'), mt(2, 'PRJ'), mt(3, 'E6'), mt(4, 'OE'), mt(6, 'PRJ')],
  4: [mt(1, 'OE'), mt(2, 'PRJ'), mt(3, 'PRJ'), mt(4, 'PRJ'), mt(6, 'PRJ')],
  5: [fr(1, 'E6'), fr(2, 'PRJ'), fr(3, 'PRJ'), fr(4, 'ACT')],
}

export const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const addDays = (date: string, n: number): string => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

const range = (from: string, to: string, rule: DayRule): Record<string, DayRule> => {
  const out: Record<string, DayRule> = {}
  for (let d = from; d <= to; d = addDays(d, 1)) out[d] = rule
  return out
}

/** Built-in holidays and events. Admin overrides replace these per date. */
export const DEFAULT_RULES: Record<string, DayRule> = {
  '2026-12-16': { off: [6], note: 'Christmas celebration (afternoon)' },
  ...range('2026-12-24', '2027-01-03', { off: 'all', note: 'Christmas holidays' }),
  '2027-01-07': { off: 'all', note: "Founders' Day & College Day" },
  ...range('2027-01-18', '2027-01-23', { off: 'all', note: 'Internal Examination 1' }),
  '2027-01-26': { off: 'all', note: 'Republic Day' },
  '2027-02-25': { off: [6], note: 'Bharatham (afternoon)' },
  '2027-02-26': { off: 'all', note: 'Bharatham' },
}

export const DEFAULT_CONFIG: ClassConfig = {
  semStart: '2026-11-30',
  semEnd: '2027-03-04',
  internal1Start: '2027-01-18',
  internal1End: '2027-01-23',
  overrides: {},
  adjust: { p1: {}, p2: {} },
}

export const TARGETS = { p1: 80, p2: 80, total: 75 } as const
