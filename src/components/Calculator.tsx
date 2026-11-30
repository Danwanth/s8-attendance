import { useState } from 'react'
import { SUBJECTS, TARGETS } from '../lib/data.js'
import { makeStat } from '../lib/engine.js'
import type { App } from '../lib/useApp.js'
import type { SubjectId } from '../lib/types.js'
import { fmtPct } from './Dashboard.js'

type Window = 'p1' | 'p2' | 'total'
const WINDOWS: { id: Window; label: string }[] = [
  { id: 'total', label: 'Whole semester' },
  { id: 'p1', label: 'Till 1st internal' },
  { id: 'p2', label: 'After 1st internal' },
]

/** Anyone can use this: type how many periods you missed and see the percentage. Nothing is saved. */
export default function Calculator({ app }: { app: App }) {
  const { summary } = app
  const [win, setWin] = useState<Window>('total')
  const [target, setTarget] = useState<number>(TARGETS.total)
  const [missed, setMissed] = useState<Record<string, string>>({})
  const [held, setHeld] = useState<Record<string, string>>({})

  const auto = (id: SubjectId) => summary[win][id].held
  const remaining = (id: SubjectId) =>
    win === 'total' ? summary.remaining.p1[id] + summary.remaining.p2[id] : summary.remaining[win][id]
  const num = (s: string | undefined) => {
    const n = Number(s)
    return s !== undefined && s !== '' && Number.isFinite(n) && n >= 0 ? Math.floor(n) : null
  }

  const pickWindow = (w: Window) => {
    setWin(w)
    setTarget(w === 'total' ? TARGETS.total : TARGETS.p1)
  }

  return (
    <section>
      <p className="muted">
        Type how many periods you missed in each subject. The number of periods held is filled in automatically, or type your own.
      </p>
      <div className="row">
        <div className="seg">
          {WINDOWS.map((w) => (
            <button key={w.id} className={win === w.id ? 'on' : ''} onClick={() => pickWindow(w.id)}>
              {w.label}
            </button>
          ))}
        </div>
        <label className="inline">
          Target
          <select value={target} onChange={(e) => setTarget(Number(e.target.value))}>
            {[75, 80, 85].map((t) => (
              <option key={t} value={t}>
                {t}%
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="subjects">
        {SUBJECTS.map((s) => {
          const h = num(held[s.id]) ?? auto(s.id)
          const m = Math.min(num(missed[s.id]) ?? 0, h)
          const stat = makeStat({ held: h, absent: m, dl: 0 }, target, remaining(s.id))
          const cls = stat.ok === null ? 'na' : stat.ok ? 'good' : 'bad'
          return (
            <article key={s.id} className="card">
              <h3>{s.short}</h3>
              <div className="inputs">
                <label>
                  Periods held
                  <input
                    inputMode="numeric"
                    placeholder={String(auto(s.id))}
                    value={held[s.id] ?? ''}
                    onChange={(e) => setHeld({ ...held, [s.id]: e.target.value })}
                  />
                </label>
                <label>
                  Periods missed
                  <input
                    inputMode="numeric"
                    placeholder="0"
                    value={missed[s.id] ?? ''}
                    onChange={(e) => setMissed({ ...missed, [s.id]: e.target.value })}
                  />
                </label>
              </div>
              <div className={`cell ${cls}`}>
                <div className="pct">{fmtPct(stat.pct)}</div>
                <div className="sub">
                  {stat.attended}/{stat.held} attended
                </div>
                {stat.ok === false && stat.held > 0 && (
                  <div className="sub warn">
                    below {target}% — attend the next {Math.ceil((target * stat.held - 100 * stat.attended) / (100 - target))} periods in a
                    row to reach it
                  </div>
                )}
                {stat.ok === true && stat.remaining > 0 && <div className="sub">can miss {stat.canMiss} more of the {stat.remaining} left</div>}
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
