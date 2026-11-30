import { useMemo, useState } from 'react'
import { saveConfig } from '../lib/client.js'
import { DEFAULT_RULES, SUBJECTS, SUBJECT_IDS, TIMETABLE, WEEKDAY_NAMES, subjectName } from '../lib/data.js'
import { getDay, instructionalDays, ruleFor, summarize, weekdayOf } from '../lib/engine.js'
import type { App } from '../lib/useApp.js'
import type { ClassConfig, DayRule, PhaseKey, SlotSubject, SubjectId } from '../lib/types.js'
import { cleanConfig } from '../lib/validate.js'
import { fmtDate } from './Dashboard.js'

const describe = (r: DayRule | undefined): string => {
  if (!r) return 'Normal day'
  if (r.off === 'all') return 'Holiday (whole day)'
  const parts: string[] = []
  if (Array.isArray(r.off) && r.off.length) parts.push(`Periods ${r.off.join(', ')} off`)
  if (r.follow) parts.push(`Follows ${WEEKDAY_NAMES[r.follow]} timetable`)
  if (r.subjects && Object.keys(r.subjects).length) parts.push('Subject changed')
  return parts.length ? parts.join(' · ') : 'Normal working day'
}

export default function Admin({ app }: { app: App }) {
  const { config, applyConfig, now, marks, serverOnline, storageReady } = app
  const [key, setKey] = useState(() => sessionStorage.getItem('att.admin') ?? '')
  const [unlocked, setUnlocked] = useState(() => !!sessionStorage.getItem('att.admin'))
  const [draft, setDraft] = useState<ClassConfig>(config)
  const [date, setDate] = useState(now.date)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const dirty = JSON.stringify(draft) !== JSON.stringify(config)
  const preview = useMemo(() => summarize(draft, marks, now), [draft, marks, now])

  if (!unlocked) {
    return (
      <section className="narrow">
        <h3>Admin</h3>
        <p className="muted">Only the class admin can change holidays and tallies for everyone.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (key.length >= 8) {
              sessionStorage.setItem('att.admin', key)
              setUnlocked(true)
            }
          }}
        >
          <input type="password" placeholder="Admin passphrase" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" />
          <button className="primary" disabled={key.length < 8}>
            Unlock
          </button>
        </form>
      </section>
    )
  }

  /* ----- day editor ----- */
  const info = getDay(date, draft)
  const { rule, isDefault } = ruleFor(date, draft)
  const follow = rule?.follow ?? weekdayOf(date)
  const base = TIMETABLE[follow] ?? []
  const allOff = rule?.off === 'all'
  const isOff = (n: number) => allOff || (Array.isArray(rule?.off) && rule.off.includes(n))

  const setRule = (r: DayRule) => {
    const clean: DayRule = { ...r }
    if (clean.off === undefined || (Array.isArray(clean.off) && clean.off.length === 0)) delete clean.off
    if (!clean.follow) delete clean.follow
    if (!clean.note) delete clean.note
    if (clean.subjects && Object.keys(clean.subjects).length === 0) delete clean.subjects
    const overrides = { ...draft.overrides }
    // an empty rule on a date with no built-in rule is just a normal day
    if (Object.keys(clean).length === 0 && !DEFAULT_RULES[date]) delete overrides[date]
    else overrides[date] = clean
    setDraft({ ...draft, overrides })
  }
  const revert = (d: string) => {
    const overrides = { ...draft.overrides }
    delete overrides[d]
    setDraft({ ...draft, overrides })
  }
  const togglePeriod = (n: number) => {
    if (allOff) {
      setRule({ ...rule, off: base.map((s) => s.n).filter((x) => x !== n) })
      return
    }
    const cur = Array.isArray(rule?.off) ? rule.off : []
    setRule({ ...rule, off: cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n] })
  }

  /* ----- lists ----- */
  const ruleDates = [...new Set([...Object.keys(DEFAULT_RULES), ...Object.keys(draft.overrides)])].sort()
  const setAdjust = (phase: PhaseKey, id: SubjectId, v: string) => {
    const n = Number(v)
    const next = { ...draft.adjust, [phase]: { ...draft.adjust[phase] } }
    if (!Number.isFinite(n) || n === 0 || v === '') delete next[phase][id]
    else next[phase][id] = Math.trunc(n)
    setDraft({ ...draft, adjust: next })
  }

  const publish = async () => {
    const clean = cleanConfig(draft)
    if (!clean) return setMsg({ ok: false, text: 'Some values are invalid (check dates).' })
    setMsg({ ok: true, text: 'Saving…' })
    const r = await saveConfig(key, clean)
    if (r.ok) {
      applyConfig(clean)
      setMsg({ ok: true, text: 'Saved. Everyone sees the new tally.' })
    } else {
      if (/passphrase/i.test(r.error ?? '')) {
        sessionStorage.removeItem('att.admin')
        setUnlocked(false)
      }
      setMsg({ ok: false, text: r.error ?? 'Could not save.' })
    }
  }

  const days = instructionalDays(draft)

  return (
    <section>
      {serverOnline === false && (
        <p className="banner warn">Server not reachable: changes can't be published to your classmates from here.</p>
      )}
      {serverOnline && !storageReady && (
        <p className="banner warn">The storage database isn't connected yet, so publishing won't work until it is.</p>
      )}

      <div className="publish">
        <div>
          {dirty ? <b>Unpublished changes</b> : <span className="muted">No changes</span>}
          {msg && <span className={msg.ok ? 'ok-msg' : 'err-msg'}> · {msg.text}</span>}
        </div>
        <div className="row">
          <button disabled={!dirty} onClick={() => setDraft(config)}>
            Discard
          </button>
          <button className="primary" disabled={!dirty} onClick={publish}>
            Publish to everyone
          </button>
        </div>
      </div>

      <article className="card">
        <h3>Edit a day</h3>
        <label className="inline">
          Date
          <input type="date" value={date} min={draft.semStart} max={draft.semEnd} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </label>
        <p className="muted">
          {fmtDate(date)} · {describe(rule)} {isDefault && rule ? '(built-in default)' : rule ? '(your change)' : ''}
          {rule?.note ? ` · ${rule.note}` : ''}
        </p>
        <div className="row wrap">
          <button className={allOff ? 'on' : ''} onClick={() => setRule({ ...rule, off: allOff ? [] : 'all' })}>
            {allOff ? 'Whole day is a holiday ✓' : 'Mark whole day as holiday'}
          </button>
          <button onClick={() => setRule({ ...rule, off: [] })}>Make it a normal working day</button>
          <button onClick={() => revert(date)} disabled={!Object.hasOwn(draft.overrides, date)}>
            Revert to default
          </button>
        </div>

        <label className="inline">
          Follow timetable of
          <select value={rule?.follow ?? 0} onChange={(e) => setRule({ ...rule, follow: Number(e.target.value) })}>
            <option value={0}>its own weekday</option>
            {[1, 2, 3, 4, 5].map((d) => (
              <option key={d} value={d}>
                {WEEKDAY_NAMES[d]}
              </option>
            ))}
          </select>
        </label>

        {base.length === 0 ? (
          <p className="muted">No classes on this day (weekend). Pick a weekday timetable above if there is a make-up class.</p>
        ) : (
          <table className="plain">
            <thead>
              <tr>
                <th>Period</th>
                <th>Subject</th>
                <th>Class held?</th>
              </tr>
            </thead>
            <tbody>
              {base.map((s) => {
                const p = info.periods.find((x) => x.n === s.n)
                return (
                  <tr key={s.n}>
                    <td>
                      P{s.n} <span className="muted">{s.start}</span>
                    </td>
                    <td>
                      <select
                        value={rule?.subjects?.[s.n] ?? s.subject}
                        onChange={(e) => {
                          const subjects = { ...(rule?.subjects ?? {}) }
                          if (e.target.value === s.subject) delete subjects[s.n]
                          else subjects[s.n] = e.target.value as SlotSubject
                          setRule({ ...rule, subjects })
                        }}
                      >
                        {SUBJECTS.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.short}
                          </option>
                        ))}
                        <option value="ACT">Activity (not counted)</option>
                      </select>
                    </td>
                    <td>
                      <input type="checkbox" checked={!isOff(s.n) && p?.subject !== 'ACT'} disabled={p?.subject === 'ACT'} onChange={() => togglePeriod(s.n)} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        <label>
          Note
          <input maxLength={80} value={rule?.note ?? ''} placeholder="e.g. Hartal, rain holiday" onChange={(e) => setRule({ ...rule, note: e.target.value })} />
        </label>
      </article>

      <article className="card">
        <h3>Total tally</h3>
        <p className="muted">
          Periods counted so far. Use the correction boxes if a class was held or skipped without being marked as such. Use + or −
          numbers.
        </p>
        <table className="plain">
          <thead>
            <tr>
              <th>Subject</th>
              <th>Till 1st internal</th>
              <th>Correction</th>
              <th>After 1st internal</th>
              <th>Correction</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {SUBJECT_IDS.map((id) => (
              <tr key={id}>
                <td>{subjectName(id)}</td>
                <td>{preview.p1[id].held}</td>
                <td>
                  <input className="num" inputMode="numeric" value={draft.adjust.p1[id] ?? ''} placeholder="0" onChange={(e) => setAdjust('p1', id, e.target.value)} />
                </td>
                <td>{preview.p2[id].held}</td>
                <td>
                  <input className="num" inputMode="numeric" value={draft.adjust.p2[id] ?? ''} placeholder="0" onChange={(e) => setAdjust('p2', id, e.target.value)} />
                </td>
                <td>
                  <b>{preview.total[id].held}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small">
          Class days counted so far: {preview.completedDays}. Instructional days in the whole semester with current holidays: {days}{' '}
          (the academic calendar says 55 for S8).
        </p>
      </article>

      <article className="card">
        <h3>Semester & internal dates</h3>
        <div className="grid2">
          {(
            [
              ['semStart', 'Semester starts'],
              ['semEnd', 'Semester ends'],
              ['internal1Start', '1st internal starts'],
              ['internal1End', '1st internal ends'],
            ] as const
          ).map(([k, label]) => (
            <label key={k}>
              {label}
              <input type="date" value={draft[k]} onChange={(e) => e.target.value && setDraft({ ...draft, [k]: e.target.value })} />
            </label>
          ))}
        </div>
        <p className="muted small">Classes up to the end of the 1st internal count in the first stat; classes after it count in the second.</p>
      </article>

      <article className="card">
        <h3>Holidays & changed days</h3>
        <table className="plain">
          <tbody>
            {ruleDates.map((d) => {
              const { rule: r, isDefault: def } = ruleFor(d, draft)
              return (
                <tr key={d}>
                  <td>{fmtDate(d)}</td>
                  <td>
                    {describe(r)}
                    {r?.note ? <span className="muted"> · {r.note}</span> : null}
                  </td>
                  <td className="muted">{def ? 'default' : 'changed'}</td>
                  <td>
                    <button className="small" onClick={() => setDate(d)}>
                      Edit
                    </button>
                    {!def && (
                      <button className="small" onClick={() => revert(d)}>
                        Revert
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </article>

      <button
        className="small"
        onClick={() => {
          sessionStorage.removeItem('att.admin')
          setUnlocked(false)
          setKey('')
        }}
      >
        Lock admin
      </button>
    </section>
  )
}
