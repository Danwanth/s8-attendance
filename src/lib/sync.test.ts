import { describe, expect, it } from 'vitest'
import { applyChanges, marksToChanges, withoutSent } from './sync.js'
import { cleanChanges } from './validate.js'
import type { Marks } from './types.js'

describe('applyChanges', () => {
  it('adds, replaces and clears marks without touching the input', () => {
    const base: Marks = { '2026-12-01': { 1: 'A', 2: 'A' }, '2026-12-02': { 3: 'DL' } }
    const out = applyChanges(base, { '2026-12-01:2': null, '2026-12-01:4': 'DL', '2026-12-02:3': null, '2026-12-03:1': 'A' })
    expect(out).toEqual({ '2026-12-01': { 1: 'A', 4: 'DL' }, '2026-12-03': { 1: 'A' } })
    expect(base).toEqual({ '2026-12-01': { 1: 'A', 2: 'A' }, '2026-12-02': { 3: 'DL' } })
  })

  it("merges two devices' edits instead of one overwriting the other", () => {
    const server: Marks = { '2026-12-01': { 1: 'A' } }
    const afterPhone = applyChanges(server, { '2026-12-02:2': 'A' })
    const afterLaptop = applyChanges(afterPhone, { '2026-12-03:5': 'DL' }) // laptop never saw the phone's edit
    expect(afterLaptop).toEqual({ '2026-12-01': { 1: 'A' }, '2026-12-02': { 2: 'A' }, '2026-12-03': { 5: 'DL' } })
  })
})

describe('marksToChanges', () => {
  it('round-trips through applyChanges', () => {
    const m: Marks = { '2026-12-01': { 1: 'A', 4: 'DL' } }
    expect(applyChanges({}, marksToChanges(m))).toEqual(m)
  })
})

describe('withoutSent', () => {
  it('keeps edits made again while a save was in flight', () => {
    const sent = { '2026-12-01:1': 'A' as const, '2026-12-01:2': 'A' as const }
    const pending = { '2026-12-01:1': 'A' as const, '2026-12-01:2': null, '2026-12-01:3': 'DL' as const }
    expect(withoutSent(pending, sent)).toEqual({ '2026-12-01:2': null, '2026-12-01:3': 'DL' })
  })
})

describe('cleanChanges', () => {
  it('accepts A, DL and null on real periods', () => {
    expect(cleanChanges({ '2026-12-01:1': 'A', '2026-12-01:6': null })).toEqual({ '2026-12-01:1': 'A', '2026-12-01:6': null })
  })
  it('rejects bad keys, values and out-of-window dates', () => {
    expect(cleanChanges({ '2026-12-01:7': 'A' })).toBeNull()
    expect(cleanChanges({ '2026-12-01': 'A' })).toBeNull()
    expect(cleanChanges({ '2026-12-01:1': 'P' })).toBeNull()
    expect(cleanChanges({ '2030-01-01:1': 'A' })).toBeNull()
    expect(cleanChanges({ '2026-02-30:1': 'A' })).toBeNull()
    expect(cleanChanges([])).toBeNull()
  })
})
