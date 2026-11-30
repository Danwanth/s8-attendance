import { SUBJECTS, TARGETS, WEEKDAY_NAMES } from '../lib/data.js'
import { getDay, makeStat, type Stat } from '../lib/engine.js'
import type { App } from '../lib/useApp.js'
import type { SubjectCount, SubjectId } from '../lib/types.js'

export const fmtPct = (p: number | null) => (p === null ? '—' : `${p % 1 === 0 ? p.toFixed(0) : p.toFixed(1)}%`)
export const fmtDate = (d: string) => {
  const [y, m, day] = d.split('-').map(Number)
  const wd = WEEKDAY_NAMES[new Date(Date.UTC(y, m - 1, day)).getUTCDay()]
  return `${wd} ${day} ${new Date(Date.UTC(y, m - 1, day)).toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' })}`
}

export function StatCell({ stat, target, showSkip }: { stat: Stat; target: number; showSkip: boolean }) {
  const cls = stat.ok === null ? 'na' : stat.ok ? 'good' : 'bad'
  let hint: string | null = null
  if (showSkip && stat.held > 0) {
    if (stat.canMiss >= 0) hint = stat.remaining > 0 ? `can miss ${stat.canMiss} more` : null
    else hint = `short by ${-stat.canMiss}, even if you attend all ${stat.remaining} left`
  }
  return (
    <div className={`cell ${cls}`}>
      <div className="pct">{fmtPct(stat.pct)}</div>
      <div className="sub">
        {stat.attended}/{stat.held} attended{stat.dl > 0 ? ` · ${stat.dl} DL` : ''}
      </div>
      {stat.ok === false && stat.held > 0 && <div className="sub warn">below {target}%</div>}
      {hint && <div className="sub">{hint}</div>}
    </div>
  )
}

const sum = (rows: SubjectCount[]): SubjectCount =>
  rows.reduce((a, b) => ({ held: a.held + b.held, absent: a.absent + b.absent, dl: a.dl + b.dl }), { held: 0, absent: 0, dl: 0 })

export default function Dashboard({ app }: { app: App }) {
  const { summary, config, now } = app
  const rem = (phase: 'p1' | 'p2', id?: SubjectId) =>
    id ? summary.remaining[phase][id] : SUBJECTS.reduce((n, s) => n + summary.remaining[phase][s.id], 0)

  const rows = [
    ...SUBJECTS.map((s) => ({ key: s.id, name: s.short, id: s.id as SubjectId | undefined })),
    { key: 'all', name: 'All subjects', id: undefined as SubjectId | undefined },
  ].map((r) => {
    const pick = (t: Record<SubjectId, SubjectCount>) => (r.id ? t[r.id] : sum(SUBJECTS.map((s) => t[s.id])))
    return {
      ...r,
      p1: makeStat(pick(summary.p1), TARGETS.p1, rem('p1', r.id)),
      p2: makeStat(pick(summary.p2), TARGETS.p2, rem('p2', r.id)),
      total: makeStat(pick(summary.total), TARGETS.total, rem('p1', r.id) + rem('p2', r.id)),
    }
  })

  const today = getDay(now.date, config)
  const todayLabel = today.periods.length
    ? today.periods.every((p) => !p.held)
      ? `No classes counted today${today.note ? ` · ${today.note}` : ''}`
      : now.minutes >= today.endMinutes
        ? "Today's classes are counted"
        : `Today's classes are added to the tally at ${endLabel(today.endMinutes)}`
    : 'No classes today'

  return (
    <section>
      <p className="muted">
        {fmtDate(now.date)} · {todayLabel}. {summary.completedDays} class days counted so far.
      </p>

      <div className="legend">
        <span>
          <b>Till 1st internal</b> needs {TARGETS.p1}%
        </span>
        <span>
          <b>After 1st internal → today</b> needs {TARGETS.p2}%
        </span>
        <span>
          <b>Whole semester</b> needs {TARGETS.total}%
        </span>
      </div>

      <div className="subjects">
        {rows.map((r) => (
          <article key={r.key} className={`card ${r.key === 'all' ? 'all' : ''}`}>
            <h3>{r.name}</h3>
            <div className="grid3">
              <div>
                <div className="label">Till 1st internal</div>
                <StatCell stat={r.p1} target={TARGETS.p1} showSkip={false} />
              </div>
              <div>
                <div className="label">After 1st internal</div>
                <StatCell stat={r.p2} target={TARGETS.p2} showSkip={false} />
              </div>
              <div>
                <div className="label">Whole semester</div>
                <StatCell stat={r.total} target={TARGETS.total} showSkip={true} />
              </div>
            </div>
          </article>
        ))}
      </div>
      <p className="muted small">
        Percentages count a period as attended unless you marked it absent. Duty leave counts as attended. Remaining periods
        come from the timetable and known holidays, so "can miss" is an estimate.
      </p>
    </section>
  )
}

const endLabel = (min: number) => {
  const h = Math.floor(min / 60)
  const m = String(min % 60).padStart(2, '0')
  return `${h > 12 ? h - 12 : h}:${m} ${h >= 12 ? 'pm' : 'am'}`
}
