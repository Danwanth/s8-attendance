import { useState } from 'react'
import Admin from './components/Admin.js'
import Calculator from './components/Calculator.js'
import Dashboard from './components/Dashboard.js'
import MarkTab from './components/Mark.js'
import { randomPassphrase } from './lib/client.js'
import { MIN_PASS } from './lib/consts.js'
import { useApp, type Sync } from './lib/useApp.js'

type Tab = 'home' | 'mark' | 'calc' | 'admin'
const TABS: { id: Tab; label: string }[] = [
  { id: 'home', label: 'Attendance' },
  { id: 'mark', label: 'My absences' },
  { id: 'calc', label: 'Calculator' },
  { id: 'admin', label: 'Admin' },
]

const SYNC_TEXT: Record<Sync, string> = {
  local: 'Saved on this device only',
  loading: 'Loading your data…',
  saving: 'Saving…',
  saved: 'Synced',
  error: "Couldn't sync yet, saved on this device, retrying",
}

function Passphrase({ app }: { app: ReturnType<typeof useApp> }) {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState(app.pass)
  const ok = value.length >= MIN_PASS
  return (
    <div className="pass">
      <button className="small" onClick={() => setOpen(!open)}>
        {app.pass ? `🔑 ${SYNC_TEXT[app.sync]}` : '🔑 Set a passphrase to sync devices'}
      </button>
      {open && (
        <div className="popover">
          <p className="muted small">
            Your passphrase keeps your absences on any device. Use the same one on your phone and laptop. Anyone who knows it can
            see and edit your absences, so keep it private and don't reuse a password.
          </p>
          <input value={value} onChange={(e) => setValue(e.target.value.trim())} placeholder="at least 10 characters" autoComplete="off" />
          <div className="row">
            <button onClick={() => setValue(randomPassphrase())}>Suggest one</button>
            <button
              className="primary"
              disabled={!ok}
              onClick={() => {
                app.setPass(value)
                setOpen(false)
              }}
            >
              Use this
            </button>
            {app.pass && (
              <button
                onClick={() => {
                  app.setPass('')
                  setValue('')
                  setOpen(false)
                }}
              >
                Sign out
              </button>
            )}
          </div>
          {app.serverOnline === false && <p className="muted small">Server not reachable, so it will work on this device only.</p>}
        </div>
      )}
    </div>
  )
}

export default function App() {
  const app = useApp()
  const [tab, setTab] = useState<Tab>('home')
  return (
    <div className="wrap">
      <header className="top">
        <div>
          <h1>Attendance</h1>
          <p className="muted">S8 CSE B · Rajagiri</p>
        </div>
        <Passphrase app={app} />
      </header>
      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
      <main>
        {tab === 'home' && <Dashboard app={app} />}
        {tab === 'mark' && <MarkTab app={app} />}
        {tab === 'calc' && <Calculator app={app} />}
        {tab === 'admin' && <Admin app={app} />}
      </main>
    </div>
  )
}
