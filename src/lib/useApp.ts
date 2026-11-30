import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fetchConfig, fetchMarks, load, saveChanges, store } from './client.js'
import { DEFAULT_CONFIG } from './data.js'
import { nowIST, summarize } from './engine.js'
import type { ClassConfig, Mark, Marks } from './types.js'
import { MIN_PASS } from './consts.js'
import { applyChanges, changeKey, marksToChanges, withoutSent, type Changes } from './sync.js'
import { cleanChanges, cleanConfig, cleanMarks } from './validate.js'

const RETRY_MIN = 5_000
const RETRY_MAX = 60_000

export type Sync = 'local' | 'loading' | 'saving' | 'saved' | 'error'

export function useApp() {
  const [now, setNow] = useState(nowIST())
  const [config, setConfig] = useState<ClassConfig>(() => cleanConfig(load('att.config', null)) ?? DEFAULT_CONFIG)
  const [serverOnline, setServerOnline] = useState<boolean | null>(null)
  const [storageReady, setStorageReady] = useState(false)
  const [pass, setPassState] = useState<string>(() => load('att.pass', ''))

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

  // personal marks: what is shown = last server copy + edits the server hasn't confirmed yet
  const [marks, setMarksState] = useState<Marks>(() => cleanMarks(load('att.marks', {})) ?? {})
  const [sync, setSync] = useState<Sync>('local')
  const marksRef = useRef(marks)
  const pendingRef = useRef<Changes>(cleanChanges(load('att.pending', {})) ?? {})
  const passRef = useRef(pass)
  const inFlight = useRef(false)
  const serverSeq = useRef(0) // bumps whenever a save returns fresh server data
  const debounce = useRef<number>(0)
  const retry = useRef<number>(0)
  const retryDelay = useRef(RETRY_MIN)

  const showMarks = useCallback((m: Marks) => {
    marksRef.current = m
    setMarksState(m)
    store('att.marks', m)
  }, [])

  const setPending = useCallback((c: Changes) => {
    pendingRef.current = c
    store('att.pending', c)
  }, [])

  const hasPending = () => Object.keys(pendingRef.current).length > 0

  const flushRef = useRef<() => Promise<void>>(async () => {})
  const flush = useCallback(() => flushRef.current(), [])

  const scheduleRetry = useCallback(() => {
    window.clearTimeout(retry.current)
    retry.current = window.setTimeout(flush, retryDelay.current)
    retryDelay.current = Math.min(retryDelay.current * 2, RETRY_MAX)
  }, [flush])

  // Sends unconfirmed edits. They stay saved on this device until the server confirms them.
  flushRef.current = async () => {
    const p = passRef.current
    if (p.length < MIN_PASS || inFlight.current) return
    window.clearTimeout(retry.current)
    const sent = pendingRef.current
    if (!Object.keys(sent).length) return setSync('saved')
    inFlight.current = true
    setSync('saving')
    const server = await saveChanges(p, sent)
    inFlight.current = false
    if (p !== passRef.current) return // signed in as someone else meanwhile
    if (!server) {
      setSync('error')
      return scheduleRetry()
    }
    retryDelay.current = RETRY_MIN
    serverSeq.current++
    const rest = withoutSent(pendingRef.current, sent)
    setPending(rest)
    showMarks(applyChanges(cleanMarks(server) ?? {}, rest))
    if (Object.keys(rest).length) void flush()
    else setSync('saved')
  }

  // load personal marks when a passphrase is set, then upload anything left unsaved
  useEffect(() => {
    if (pass.length < MIN_PASS) {
      setSync('local')
      return
    }
    let live = true
    const seq = serverSeq.current
    setSync('loading')
    fetchMarks(pass).then((m) => {
      if (!live) return
      if (m && seq === serverSeq.current) showMarks(applyChanges(cleanMarks(m) ?? {}, pendingRef.current))
      if (hasPending()) void flush()
      else setSync(m ? 'saved' : 'local')
    })
    return () => {
      live = false
    }
  }, [pass, flush, showMarks])

  // retry as soon as the connection or the tab comes back
  useEffect(() => {
    const again = () => {
      if (document.visibilityState === 'visible' && hasPending()) {
        retryDelay.current = RETRY_MIN
        void flush()
      }
    }
    window.addEventListener('online', again)
    window.addEventListener('focus', again)
    document.addEventListener('visibilitychange', again)
    return () => {
      window.removeEventListener('online', again)
      window.removeEventListener('focus', again)
      document.removeEventListener('visibilitychange', again)
    }
  }, [flush])

  const setPass = useCallback(
    (p: string) => {
      const old = passRef.current
      if (p === old) return
      store('att.pass', p)
      window.clearTimeout(debounce.current)
      window.clearTimeout(retry.current)
      if (old.length < MIN_PASS && p.length >= MIN_PASS) {
        // first sign-in on this device: keep the marks made so far and upload them
        setPending(marksToChanges(marksRef.current))
      } else {
        // a different passphrase means different data: don't carry marks across people
        setPending({})
        showMarks({})
      }
      passRef.current = p
      setPassState(p)
    },
    [setPending, showMarks],
  )

  const edit = useCallback(
    (date: string, periods: number[], mark: Mark | null) => {
      const changes: Changes = {}
      for (const n of periods) changes[changeKey(date, n)] = mark
      showMarks(applyChanges(marksRef.current, changes))
      if (passRef.current.length < MIN_PASS) return
      setPending({ ...pendingRef.current, ...changes })
      setSync('saving')
      window.clearTimeout(debounce.current)
      debounce.current = window.setTimeout(flush, 600)
    },
    [flush, setPending, showMarks],
  )

  const setMark = useCallback((date: string, n: number, mark: Mark | null) => edit(date, [n], mark), [edit])
  const setDay = useCallback((date: string, periods: number[], mark: Mark | null) => edit(date, periods, mark), [edit])

  const summary = useMemo(() => summarize(config, marks, now), [config, marks, now])

  const applyConfig = useCallback((c: ClassConfig) => {
    setConfig(c)
    store('att.config', c)
  }, [])

  return { now, config, applyConfig, serverOnline, storageReady, pass, setPass, marks, setMark, setDay, sync, summary }
}

export type App = ReturnType<typeof useApp>
