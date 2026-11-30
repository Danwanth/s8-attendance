import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fetchConfig, fetchMarks, load, saveMarks, store } from './client.js'
import { DEFAULT_CONFIG } from './data.js'
import { nowIST, summarize } from './engine.js'
import type { ClassConfig, Mark, Marks } from './types.js'
import { MIN_PASS } from './consts.js'
import { cleanConfig, cleanMarks } from './validate.js'

export type Sync = 'local' | 'loading' | 'saving' | 'saved' | 'error'

export function useApp() {
  const [now, setNow] = useState(nowIST())
  const [config, setConfig] = useState<ClassConfig>(() => cleanConfig(load('att.config', null)) ?? DEFAULT_CONFIG)
  const [serverOnline, setServerOnline] = useState<boolean | null>(null)
  const [storageReady, setStorageReady] = useState(false)
  const [pass, setPassState] = useState<string>(() => load('att.pass', ''))
  const [marks, setMarks] = useState<Marks>(() => cleanMarks(load('att.marks', {})) ?? {})
  const [sync, setSync] = useState<Sync>('local')
  const timer = useRef<number>(0)
  const passRef = useRef(pass)
  passRef.current = pass

  useEffect(() => {
    const t = window.setInterval(() => setNow(nowIST()), 30_000)
    return () => window.clearInterval(t)
  }, [])

  // class config from the server (holidays, adjustments, phase dates)
  useEffect(() => {
    fetchConfig().then((r) => {
      setServerOnline(!!r)
      setStorageReady(!!r?.storage)
      const c = cleanConfig(r?.config)
      if (c) {
        setConfig(c)
        store('att.config', c)
      }
    })
  }, [])

  // personal marks from the server when a passphrase is set
  useEffect(() => {
    if (pass.length < MIN_PASS) {
      setSync('local')
      return
    }
    let live = true
    setSync('loading')
    fetchMarks(pass).then((m) => {
      if (!live) return
      if (m) {
        const clean = cleanMarks(m) ?? {}
        setMarks(clean)
        store('att.marks', clean)
        setSync('saved')
      } else setSync('local')
    })
    return () => {
      live = false
    }
  }, [pass])

  const setPass = useCallback((p: string) => {
    store('att.pass', p)
    if (p !== passRef.current) {
      // a different passphrase means different data: don't carry marks across people
      setMarks({})
      store('att.marks', {})
    }
    setPassState(p)
  }, [])

  const persist = useCallback((next: Marks) => {
    store('att.marks', next)
    if (passRef.current.length < MIN_PASS) return
    setSync('saving')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(async () => {
      const ok = await saveMarks(passRef.current, next)
      setSync(ok ? 'saved' : 'error')
    }, 600)
  }, [])

  const setMark = useCallback(
    (date: string, n: number, mark: Mark | null) => {
      setMarks((prev) => {
        const row = { ...(prev[date] ?? {}) }
        if (mark) row[n] = mark
        else delete row[n]
        const next = { ...prev }
        if (Object.keys(row).length) next[date] = row
        else delete next[date]
        persist(next)
        return next
      })
    },
    [persist],
  )

  const setDay = useCallback(
    (date: string, periods: number[], mark: Mark | null) => {
      setMarks((prev) => {
        const row = { ...(prev[date] ?? {}) }
        for (const n of periods) {
          if (mark) row[n] = mark
          else delete row[n]
        }
        const next = { ...prev }
        if (Object.keys(row).length) next[date] = row
        else delete next[date]
        persist(next)
        return next
      })
    },
    [persist],
  )

  const summary = useMemo(() => summarize(config, marks, now), [config, marks, now])

  const applyConfig = useCallback((c: ClassConfig) => {
    setConfig(c)
    store('att.config', c)
  }, [])

  return { now, config, applyConfig, serverOnline, storageReady, pass, setPass, marks, setMark, setDay, sync, summary }
}

export type App = ReturnType<typeof useApp>
