import { describe, expect, it } from 'vitest'
import {
  addMonthsIso,
  formatMakeupLimitBadge,
  getEffectiveLimit,
  getMakeupUrgency,
  getPaoDeadline,
  sortMakeupItems,
  validateMakeupInput
} from '@/modules/makeup/services/makeupService'
import type { MakeupItem } from '@/modules/makeup/types/makeup'

function makeItem(overrides: Partial<MakeupItem> = {}): MakeupItem {
  return {
    id: 'mk-1',
    familyId: 'fam-1',
    memberId: null,
    brand: 'Wardah',
    productName: 'Colorfit Matte Foundation',
    shade: '22N Light Ivory',
    category: 'face',
    paoMonths: 12,
    openedAt: null,
    expiresAt: null,
    batchCode: null,
    photoPath: null,
    sourceMode: 'manual',
    status: 'active',
    notes: null,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    ...overrides
  }
}

describe('makeupService', () => {
  const today = '2026-12-30'

  it('menghitung penambahan bulan kalender dengan menjepit akhir bulan secara aman', () => {
    expect(addMonthsIso('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonthsIso('2023-02-28', 12)).toBe('2024-02-28')
    expect(addMonthsIso('2024-02-29', 12)).toBe('2025-02-28')
    expect(addMonthsIso('2026-06-15', 12)).toBe('2027-06-15')
    expect(addMonthsIso('invalid', 12)).toBeNull()
  })

  it('menghitung batas PAO dari tanggal buka pertama dan jumlah bulan PAO', () => {
    expect(getPaoDeadline({ openedAt: '2026-01-10', paoMonths: 12 })).toBe('2027-01-10')
    expect(getPaoDeadline({ openedAt: null, paoMonths: 12 })).toBeNull()
    expect(getPaoDeadline({ openedAt: '2026-01-10', paoMonths: null })).toBeNull()
  })

  it('memilih tanggal batas maksimal pakai yang lebih cepat antara PAO dan EXP kemasan', () => {
    const paoEarlier = getEffectiveLimit(
      { openedAt: '2026-01-15', paoMonths: 12, expiresAt: '2028-05-31' },
      today
    )
    expect(paoEarlier).toEqual({ date: '2027-01-15', reason: 'pao', daysLeft: 16 })

    const expEarlier = getEffectiveLimit(
      { openedAt: '2026-12-01', paoMonths: 24, expiresAt: '2027-02-01' },
      today
    )
    expect(expEarlier).toEqual({ date: '2027-02-01', reason: 'exp', daysLeft: 33 })

    const sameDay = getEffectiveLimit(
      { openedAt: '2026-01-15', paoMonths: 12, expiresAt: '2027-01-15' },
      today
    )
    expect(sameDay).toEqual({ date: '2027-01-15', reason: 'both', daysLeft: 16 })
  })

  it('menentukan tingkat urgensi produk secara akurat', () => {
    expect(
      getMakeupUrgency({ openedAt: '2025-12-01', paoMonths: 12, expiresAt: '2028-01-01' }, today)
    ).toBe('expired')

    expect(
      getMakeupUrgency({ openedAt: '2026-01-15', paoMonths: 12, expiresAt: '2028-01-01' }, today)
    ).toBe('expiring_soon')

    expect(
      getMakeupUrgency({ openedAt: '2026-10-01', paoMonths: 12, expiresAt: '2028-01-01' }, today)
    ).toBe('safe')

    expect(
      getMakeupUrgency({ openedAt: null, paoMonths: 12, expiresAt: '2028-01-01' }, today)
    ).toBe('unopened')

    expect(
      getMakeupUrgency({ openedAt: '2026-10-01', paoMonths: null, expiresAt: null }, today)
    ).toBe('unknown')
  })

  it('memformat label status batas pakai dalam bahasa Indonesia', () => {
    expect(
      formatMakeupLimitBadge({ openedAt: '2025-12-20', paoMonths: 12, expiresAt: null }, today)
    ).toBe('Lewat 10 hari (PAO)')

    expect(
      formatMakeupLimitBadge({ openedAt: '2026-01-15', paoMonths: 12, expiresAt: '2028-05-01' }, today)
    ).toBe('Sisa 16 hari (PAO)')

    expect(
      formatMakeupLimitBadge({ openedAt: null, paoMonths: 12, expiresAt: null }, today)
    ).toBe('Belum dibuka · PAO 12M')
  })

  it('mengurutkan produk yang paling mendesak di bagian atas', () => {
    const items = [
      makeItem({ id: 'unopened', productName: 'Blush', openedAt: null, paoMonths: 12 }),
      makeItem({ id: 'safe', productName: 'Serum', openedAt: '2026-11-01', paoMonths: 12 }),
      makeItem({ id: 'expired', productName: 'Mascara', openedAt: '2026-06-01', paoMonths: 6 }),
      makeItem({ id: 'soon', productName: 'Lip Cream', openedAt: '2026-01-10', paoMonths: 12 })
    ]

    const sorted = sortMakeupItems(items, today)
    expect(sorted.map((item) => item.id)).toEqual(['expired', 'soon', 'safe', 'unopened'])
  })

  it('memvalidasi isian wajib merek, nama produk, dan rentang PAO', () => {
    expect(
      validateMakeupInput({ brand: '', productName: 'Lipstik', category: 'lip' })
    ).toBe('Nama merek wajib diisi.')
    expect(
      validateMakeupInput({ brand: 'Wardah', productName: ' ', category: 'lip' })
    ).toBe('Nama produk wajib diisi.')
    expect(
      validateMakeupInput({ brand: 'Wardah', productName: 'Lipstik', category: 'lip', paoMonths: 0 })
    ).toContain('1 sampai 120 bulan')
    expect(
      validateMakeupInput({
        brand: 'Wardah',
        productName: 'Lipstik',
        category: 'lip',
        paoMonths: 12,
        openedAt: '2026-12-30'
      })
    ).toBeNull()
  })
})
