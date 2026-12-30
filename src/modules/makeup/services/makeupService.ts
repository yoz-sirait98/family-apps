import {
  makeupRepository
} from '@/modules/makeup/repositories/makeupRepository'
import {
  makeupStorageRepository,
  type PreparedMakeupImage
} from '@/modules/makeup/repositories/makeupStorageRepository'
import { prepareRecipeImageUpload } from '@/modules/recipes/services/imageCompressionService'
import {
  diffDays,
  formatMediumDate,
  getTodayIso,
  parseIsoDate,
  toIsoDate
} from '@/utils/date'
import type {
  MakeupItem,
  MakeupUrgency,
  SaveMakeupItemInput,
  SaveMakeupResult,
  SaveMakeupWithPhotoInput
} from '@/modules/makeup/types/makeup'

export const MAKEUP_EXPIRING_SOON_DAYS = 30

export interface MakeupEffectiveLimit {
  date: string
  reason: 'pao' | 'exp' | 'both'
  daysLeft: number
}

/**
 * Menambahkan sejumlah bulan kalender ke tanggal YYYY-MM-DD dengan menjepit akhir bulan
 * (mis. 31 Jan + 1 bulan = 28/29 Feb, bukan meluap ke Maret).
 */
export function addMonthsIso(isoDate: string, months: number): string | null {
  const time = parseIsoDate(isoDate)
  if (time === null || !Number.isInteger(months) || months < 0) return null

  const base = new Date(time)
  const startYear = base.getUTCFullYear()
  const startMonth = base.getUTCMonth()
  const startDay = base.getUTCDate()

  const totalMonths = startMonth + months
  const targetYear = startYear + Math.floor(totalMonths / 12)
  const targetMonth = ((totalMonths % 12) + 12) % 12

  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate()
  const clampedDay = Math.min(startDay, lastDayOfTargetMonth)

  return toIsoDate(Date.UTC(targetYear, targetMonth, clampedDay))
}

export function getPaoDeadline(
  item: Pick<MakeupItem, 'openedAt' | 'paoMonths'>
): string | null {
  if (!item.openedAt || !item.paoMonths || item.paoMonths < 1) return null
  return addMonthsIso(item.openedAt, item.paoMonths)
}

export function getEffectiveLimit(
  item: Pick<MakeupItem, 'openedAt' | 'paoMonths' | 'expiresAt'>,
  todayIso: string = getTodayIso()
): MakeupEffectiveLimit | null {
  const paoDate = getPaoDeadline(item)
  const expDate = item.expiresAt && parseIsoDate(item.expiresAt) !== null ? item.expiresAt : null

  if (paoDate && expDate) {
    if (paoDate === expDate) {
      return { date: paoDate, reason: 'both', daysLeft: diffDays(todayIso, paoDate) }
    }
    const chosen = paoDate < expDate ? paoDate : expDate
    const reason = paoDate < expDate ? 'pao' : 'exp'
    return { date: chosen, reason, daysLeft: diffDays(todayIso, chosen) }
  }

  if (paoDate) {
    return { date: paoDate, reason: 'pao', daysLeft: diffDays(todayIso, paoDate) }
  }

  if (expDate) {
    return { date: expDate, reason: 'exp', daysLeft: diffDays(todayIso, expDate) }
  }

  return null
}

export function getMakeupUrgency(
  item: Pick<MakeupItem, 'openedAt' | 'paoMonths' | 'expiresAt'>,
  todayIso: string = getTodayIso()
): MakeupUrgency {
  const limit = getEffectiveLimit(item, todayIso)
  if (limit) {
    if (limit.daysLeft <= 0) return 'expired'
    if (limit.daysLeft <= MAKEUP_EXPIRING_SOON_DAYS) return 'expiring_soon'
  }
  if (!item.openedAt) return 'unopened'
  if (limit) return 'safe'
  return 'unknown'
}

export function formatMakeupLimitBadge(
  item: Pick<MakeupItem, 'openedAt' | 'paoMonths' | 'expiresAt'>,
  todayIso: string = getTodayIso()
): string {
  const limit = getEffectiveLimit(item, todayIso)
  const sourceLabel =
    limit?.reason === 'pao'
      ? 'PAO'
      : limit?.reason === 'exp'
        ? 'EXP'
        : limit?.reason === 'both'
          ? 'PAO & EXP'
          : ''

  if (limit) {
    if (limit.daysLeft < 0) {
      return `Lewat ${Math.abs(limit.daysLeft)} hari (${sourceLabel})`
    }
    if (limit.daysLeft === 0) {
      return `Batas pakai hari ini (${sourceLabel})`
    }
    if (limit.daysLeft === 1) {
      return `Besok batas pakai (${sourceLabel})`
    }
    if (limit.daysLeft <= MAKEUP_EXPIRING_SOON_DAYS) {
      return `Sisa ${limit.daysLeft} hari (${sourceLabel})`
    }
    if (!item.openedAt) {
      return `Belum dibuka · EXP ${formatMediumDate(limit.date)}`
    }
    const approxMonths = Math.floor(limit.daysLeft / 30)
    if (approxMonths >= 1) {
      return `Aman · ±${approxMonths} bln lagi`
    }
    return `Aman · ${limit.daysLeft} hari lagi`
  }

  if (!item.openedAt) {
    return item.paoMonths ? `Belum dibuka · PAO ${item.paoMonths}M` : 'Belum dibuka'
  }

  return 'Batas pakai belum diisi'
}

const URGENCY_RANK: Record<MakeupUrgency, number> = {
  expired: 0,
  expiring_soon: 1,
  safe: 2,
  unopened: 3,
  unknown: 4
}

export function sortMakeupItems(
  items: readonly MakeupItem[],
  todayIso: string = getTodayIso()
): MakeupItem[] {
  return [...items].sort((a, b) => {
    const urgDiff =
      URGENCY_RANK[getMakeupUrgency(a, todayIso)] - URGENCY_RANK[getMakeupUrgency(b, todayIso)]
    if (urgDiff !== 0) return urgDiff

    const limA = getEffectiveLimit(a, todayIso)
    const limB = getEffectiveLimit(b, todayIso)
    if (limA && limB && limA.daysLeft !== limB.daysLeft) {
      return limA.daysLeft - limB.daysLeft
    }
    if (limA && !limB) return -1
    if (!limA && limB) return 1

    const brandCmp = a.brand.localeCompare(b.brand, 'id', { sensitivity: 'base' })
    if (brandCmp !== 0) return brandCmp
    return a.productName.localeCompare(b.productName, 'id', { sensitivity: 'base' })
  })
}

export function validateMakeupInput(input: SaveMakeupItemInput): string | null {
  if (!input.brand.trim()) {
    return 'Nama merek wajib diisi.'
  }
  if (!input.productName.trim()) {
    return 'Nama produk wajib diisi.'
  }
  if (input.paoMonths !== null && input.paoMonths !== undefined) {
    if (!Number.isInteger(input.paoMonths) || input.paoMonths < 1 || input.paoMonths > 120) {
      return 'Batas pakai setelah dibuka (PAO) harus antara 1 sampai 120 bulan.'
    }
  }
  if (input.openedAt && parseIsoDate(input.openedAt) === null) {
    return 'Tanggal pertama kali dibuka tidak valid.'
  }
  if (input.expiresAt && parseIsoDate(input.expiresAt) === null) {
    return 'Tanggal kedaluwarsa kemasan tidak valid.'
  }
  return null
}

export const makeupService = {
  addMonthsIso,
  getPaoDeadline,
  getEffectiveLimit,
  getMakeupUrgency,
  formatMakeupLimitBadge,
  sortMakeupItems,
  validateMakeupInput,

  async saveItemWithPhoto(
    familyId: string,
    itemId: string | null,
    input: SaveMakeupWithPhotoInput
  ): Promise<SaveMakeupResult> {
    const validationError = validateMakeupInput(input)
    if (validationError) {
      throw new Error(validationError)
    }

    let preparedImage: PreparedMakeupImage | null = null
    if (input.newPhotoFile) {
      preparedImage = await prepareRecipeImageUpload(input.newPhotoFile)
    }

    const previousPhotoPath = input.existingPhotoPath ?? input.photoPath ?? null
    const shouldClearPhoto = Boolean(input.removePhoto && !preparedImage)
    const initialPhotoPath = shouldClearPhoto ? null : previousPhotoPath

    let savedItem: MakeupItem
    if (itemId) {
      savedItem = await makeupRepository.updateItem(familyId, itemId, {
        ...input,
        photoPath: initialPhotoPath
      })
    } else {
      savedItem = await makeupRepository.createItem(familyId, {
        ...input,
        photoPath: initialPhotoPath
      })
    }

    if (preparedImage) {
      let uploadedPath: string | null = null
      try {
        uploadedPath = await makeupStorageRepository.uploadMakeupPhoto(
          familyId,
          savedItem.id,
          preparedImage
        )
        savedItem = await makeupRepository.updateItem(familyId, savedItem.id, {
          photoPath: uploadedPath
        })
      } catch (err) {
        if (uploadedPath) {
          try {
            await makeupStorageRepository.removeObjects([uploadedPath])
          } catch {
            // Pembersihan best-effort bila update kolom foto gagal.
          }
        }
        const uploadMessage =
          err instanceof Error ? err.message : 'Foto produk belum berhasil diunggah.'
        return {
          item: savedItem,
          photoUploadError: `Catatan makeup sudah tersimpan, tetapi foto belum terunggah: ${uploadMessage}`
        }
      }

      if (previousPhotoPath && previousPhotoPath !== uploadedPath) {
        try {
          await makeupStorageRepository.removeObjects([previousPhotoPath])
        } catch {
          // Kegagalan hapus foto lama tidak membatalkan penyimpanan data.
        }
      }

      return { item: savedItem, photoUploadError: null }
    }

    if (shouldClearPhoto && previousPhotoPath) {
      try {
        await makeupStorageRepository.removeObjects([previousPhotoPath])
      } catch {
        // Kegagalan hapus objek lama tidak membatalkan perubahan data.
      }
    }

    return { item: savedItem, photoUploadError: null }
  },

  async deleteItemWithPhoto(
    familyId: string,
    item: Pick<MakeupItem, 'id' | 'photoPath'>
  ): Promise<void> {
    await makeupRepository.deleteItem(familyId, item.id)
    if (item.photoPath) {
      try {
        await makeupStorageRepository.removeObjects([item.photoPath])
      } catch {
        // Data sudah terhapus; pembersihan objek storage bersifat best-effort.
      }
    }
  }
}
