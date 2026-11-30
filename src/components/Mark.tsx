import { useState } from 'react'
import { addDays, getDay, weekdayOf } from '../lib/engine.js'
import { subjectName } from '../lib/data.js'
import type { App } from '../lib/useApp.js'
import type { Mark } from '../lib/types.js'
import { fmtDate } from './Dashboard.js'

const mondayOf = (d: string) => addDays(d, -((weekdayOf(d) + 6) % 7))
const next = (m: Mark | undefined): Mark | null => (m === undefined ? 'A' : m === 'A' ? 'DL' : null)

export default function MarkTab({ app }: { app: App }) {
  const { now, config, marks, setMark, setDay } = app
  const [week, setWeek] = useState(mondayOf(now.date))
  const days = [0, 1, 2, 3, 4].map((i) => getDay(addDays(week, i), config))

  return (
    <section>
      <p className="muted">
        Everything counts as <b>present</b> automatically. Tap a period only to mark it <b>Absent</b>, tap again for{' '}
        <b>Duty leave</b>, once more to clear.
      </p>
      <div className="weeknav">
        <button onClick={() => setWeek(addDays(week, -7))}>← Prev</button>
        <button onClick={() => setWeek(mondayOf(now.date))}>This week</button>
        <button onClick={() => setWeek(addDays(week, 7))}>Next →</button>
      </div>

      {days.map((day) => {
        const held = day.periods.filter((p) => p.held)
        const future = day.date > now.date
        const allAbsent = held.length > 0 && held.every((p) => marks[day.date]?.[p.n] === 'A')
        return (
          <article key={day.date} className={`card day ${future ? 'future' : ''}`}>
            <header>
              <h3>{fmtDate(day.date)}</h3>
              {day.note && <span className="tag">{day.note}</span>}
              {held.length > 0 && !future && (
                <button className="small" onClick={() => setDay(day.date, held.map((p) => p.n), allAbsent ? null : 'A')}>
                  {allAbsent ? 'Clear day' : 'Whole day absent'}
                </button>
              )}
            </header>
            {day.periods.length === 0 && <p className="muted">No classes.</p>}
            <div className="chips">
              {day.periods.map((p) => {
                const m = marks[day.date]?.[p.n]
                const cls = !p.held ? 'off' : m === 'A' ? 'absent' : m === 'DL' ? 'dl' : 'present'
                return (
                  <button
                    key={p.n}
                    className={`chip ${cls}`}
                    disabled={!p.held || future}
                    onClick={() => setMark(day.date, p.n, next(m))}
                    title={p.held ? 'Tap to change' : p.subject === 'ACT' ? 'Activity hour (not counted)' : 'Not held'}
                  >
                    <span className="n">P{p.n}</span>
                    <span>{subjectName(p.subject)}</span>
                    <span className="st">
                      {!p.held ? (p.subject === 'ACT' ? 'not counted' : 'no class') : m === 'A' ? 'Absent' : m === 'DL' ? 'Duty leave' : 'Present'}
                    </span>
                  </button>
                )
              })}
            </div>
          </article>
        )
      })}
    </section>
  )
}
