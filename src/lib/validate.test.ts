import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG } from './data.js'
import { cleanConfig, cleanMarks } from './validate.js'

describe('cleanMarks', () => {
  it('accepts A and DL on real periods', () => {
    expect(cleanMarks({ '2026-12-01': { 1: 'A', 2: 'DL' } })).toEqual({ '2026-12-01': { 1: 'A', 2: 'DL' } })
  })
  it('rejects other values, bad dates, bad periods and out-of-window dates', () => {
    expect(cleanMarks({ '2026-12-01': { 1: 'P' } })).toBeNull()
    expect(cleanMarks({ '2026-13-01': { 1: 'A' } })).toBeNull()
    expect(cleanMarks({ '2026-12-01': { 9: 'A' } })).toBeNull()
    expect(cleanMarks({ '2030-01-01': { 1: 'A' } })).toBeNull()
    expect(cleanMarks([])).toBeNull()
    expect(cleanMarks('x')).toBeNull()
  })
  it('caps the number of entries', () => {
    const big: Record<string, Record<string, string>> = {}
    for (let i = 0; i < 242; i++) {
      const d = new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10) // every day of the window
      big[d] = { 1: 'A', 2: 'A', 3: 'A', 4: 'A', 6: 'A' }
    }
    expect(cleanMarks(big)).toBeNull()
  })
})

describe('cleanConfig', () => {
  it('accepts the default config', () => {
    expect(cleanConfig(DEFAULT_CONFIG)).toEqual(DEFAULT_CONFIG)
  })
  it('strips unknown fields', () => {
    const c = cleanConfig({ ...DEFAULT_CONFIG, evil: 1, overrides: { '2026-12-01': { off: 'all', x: 1 } } })
    expect(c?.overrides['2026-12-01']).toEqual({ off: 'all' })
    expect((c as unknown as Record<string, unknown>).evil).toBeUndefined()
  })
  it('rejects bad dates, ordering, shapes and wild adjustments', () => {
    expect(cleanConfig({ ...DEFAULT_CONFIG, semStart: '2027-05-01' })).toBeNull()
    expect(cleanConfig({ ...DEFAULT_CONFIG, internal1Start: 'soon' })).toBeNull()
    expect(cleanConfig({ ...DEFAULT_CONFIG, overrides: { '2026-12-01': { off: [9] } } })).toBeNull()
    expect(cleanConfig({ ...DEFAULT_CONFIG, overrides: { '2026-12-01': { follow: 7 } } })).toBeNull()
    expect(cleanConfig({ ...DEFAULT_CONFIG, adjust: { p1: { E5: 9999 }, p2: {} } })).toBeNull()
    expect(cleanConfig({ ...DEFAULT_CONFIG, adjust: { p1: { HACK: 1 }, p2: {} } })).toBeNull()
    expect(cleanConfig(null)).toBeNull()
  })
})
