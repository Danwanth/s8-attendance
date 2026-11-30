import type { Mark, Marks } from './types.js'

/**
 * Edits not yet confirmed by the server, keyed "YYYY-MM-DD:period".
 * A value of null means "clear this period" (back to present).
 * Sending edits instead of the whole marks object lets the server merge them,
 * so one device can never wipe out what another device saved.
 */
export type Changes = Record<string, Mark | null>

export const changeKey = (date: string, n: number | string): string => `${date}:${n}`

/** Applies changes on top of marks without mutating either. */
export const applyChanges = (marks: Marks, changes: Changes): Marks => {
  const out: Marks = {}
  for (const [d, row] of Object.entries(marks)) out[d] = { ...row }
  for (const [key, mark] of Object.entries(changes)) {
    const [date, n] = key.split(':')
    const row = out[date] ?? {}
    if (mark) row[n] = mark
    else delete row[n]
    if (Object.keys(row).length) out[date] = row
    else delete out[date]
  }
  return out
}

/** Every mark as a change, used to upload marks made before a passphrase was set. */
export const marksToChanges = (marks: Marks): Changes => {
  const out: Changes = {}
  for (const [date, row] of Object.entries(marks)) for (const [n, mark] of Object.entries(row)) out[changeKey(date, n)] = mark
  return out
}

/** Drops the changes the server confirmed, keeping any made again while the request was in flight. */
export const withoutSent = (pending: Changes, sent: Changes): Changes => {
  const out: Changes = {}
  for (const [k, v] of Object.entries(pending)) if (!(k in sent) || sent[k] !== v) out[k] = v
  return out
}
