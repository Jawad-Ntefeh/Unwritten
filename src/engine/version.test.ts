import { describe, expect, it } from 'vitest'
import { ENGINE_VERSION, STORAGE_PREFIX } from './version'

describe('engine setup', () => {
  it('exposes the phase 0 engine version and storage prefix', () => {
    expect(ENGINE_VERSION).toBe(0)
    expect(STORAGE_PREFIX).toBe('unwritten')
  })
})
