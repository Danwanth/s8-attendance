export type SubjectId = 'E5' | 'E6' | 'OE' | 'PRJ'
export type SlotSubject = SubjectId | 'ACT'

export interface Slot {
  n: number
  subject: SlotSubject
  start: string
  end: string
}

/** Admin rule for one date. A rule replaces the built-in default for that date. */
export interface DayRule {
  /** 'all' = whole-day holiday, number[] = only these periods are off */
  off?: 'all' | number[]
  /** Follow another weekday's timetable (1 = Mon … 5 = Fri), e.g. a make-up Saturday */
  follow?: number
  /** Change the subject taught in a period on this date */
  subjects?: Record<number, SlotSubject>
  note?: string
}

export type PhaseKey = 'p1' | 'p2'

export interface ClassConfig {
  semStart: string
  semEnd: string
  internal1Start: string
  internal1End: string
  /** Admin overrides by date (YYYY-MM-DD). Absence of a key = use the built-in default rule. */
  overrides: Record<string, DayRule>
  /** Manual corrections to the held-period count, per phase and subject */
  adjust: Record<PhaseKey, Partial<Record<SubjectId, number>>>
}

export type Mark = 'A' | 'DL'
/** Personal marks: date -> period number -> mark */
export type Marks = Record<string, Record<string, Mark>>

export interface SubjectCount {
  held: number
  absent: number
  dl: number
}

export type Tally = Record<SubjectId, SubjectCount>

export interface Now {
  date: string
  minutes: number
}
