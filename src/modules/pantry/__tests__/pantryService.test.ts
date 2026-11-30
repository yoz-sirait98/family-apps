import { describe, expect, it } from 'vitest'
import {
  formatExpiryBadge,
  getDaysUntilExpiry,
  getExpiryUrgency,
  sortPantryItems
} from '../services/pantryService'
import type { PantryItem } from '@/modules/pantry/types/pantry'

function makeItem(overrides: Partial<PantryItem>): PantryItem {
  return {
    id: 'item-1',
    familyId: 'fam-1',
    name: 'Bayam',
    category: 'sayur',
    storageLocation: 'fridge',
    quantity: 1,
    unit: 'ikat',
    purchasedAt: '2026-11-28',
    expiresAt: null,
    expirySource: 'manual',
    condition: 'fresh',
    status: 'available',
    storageTip: null,
    notes: null,
    createdAt: '2026-11-28T00:00:00Z',
    updatedAt: '2026-11-28T00:00:00Z',
    ...overrides
  }
}

describe('pantryService', () => {
  const today = '2026-11-30'

  it('menghitung selisih hari kadaluarsa secara deterministik', () => {
    expect(getDaysUntilExpiry('2026-11-28', today)).toBe(-2)
    expect(getDaysUntilExpiry('2026-11-30', today)).toBe(0)
    expect(getDaysUntilExpiry('2026-12-03', today)).toBe(3)
    expect(getDaysUntilExpiry(null, today)).toBeNull()
  })

  it('menentukan urgensi berdasarkan tanggal kadaluarsa dan kondisi fisik', () => {
    expect(getExpiryUrgency({ expiresAt: '2026-11-29', condition: 'fresh' }, today)).toBe('expired')
    expect(getExpiryUrgency({ expiresAt: '2026-12-02', condition: 'fresh' }, today)).toBe(
      'expiring_soon'
    )
    expect(getExpiryUrgency({ expiresAt: '2026-12-10', condition: 'use_soon' }, today)).toBe(
      'expiring_soon'
    )
    expect(getExpiryUrgency({ expiresAt: '2026-12-10', condition: 'spoiled' }, today)).toBe(
      'expired'
    )
    expect(getExpiryUrgency({ expiresAt: '2026-12-10', condition: 'fresh' }, today)).toBe('fresh')
    expect(getExpiryUrgency({ expiresAt: null, condition: 'fresh' }, today)).toBe('none')
  })

  it('memformat label kadaluarsa dalam bahasa Indonesia', () => {
    expect(formatExpiryBadge({ expiresAt: '2026-11-28', condition: 'fresh' }, today)).toBe(
      'Lewat 2 hari'
    )
    expect(formatExpiryBadge({ expiresAt: '2026-11-30', condition: 'fresh' }, today)).toBe(
      'Kadaluarsa hari ini'
    )
    expect(formatExpiryBadge({ expiresAt: '2026-12-01', condition: 'fresh' }, today)).toBe(
      'Besok kadaluarsa'
    )
    expect(formatExpiryBadge({ expiresAt: '2026-12-10', condition: 'spoiled' }, today)).toBe(
      'Rusak / perlu dibuang'
    )
  })

  it('mengurutkan bahan paling mendesak di bagian atas', () => {
    const items = [
      makeItem({ id: 'a', name: 'Beras', expiresAt: null }),
      makeItem({ id: 'b', name: 'Wortel', expiresAt: '2026-12-08' }),
      makeItem({ id: 'c', name: 'Susu', expiresAt: '2026-12-01' }),
      makeItem({ id: 'd', name: 'Bayam', expiresAt: '2026-11-29' })
    ]

    const sorted = sortPantryItems(items, today)
    expect(sorted.map((i) => i.name)).toEqual(['Bayam', 'Susu', 'Wortel', 'Beras'])
  })
})
