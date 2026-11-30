import { prepareRecipeImageUpload } from '@/modules/recipes/services/imageCompressionService'
import type { PantryExpiryUrgency, PantryItem } from '@/modules/pantry/types/pantry'

export interface AiVisionImagePayload {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp'
  base64Data: string
}

export function getTodayIso(now: Date = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getDaysUntilExpiry(
  expiresAt: string | null,
  todayIso: string = getTodayIso()
): number | null {
  if (!expiresAt) return null
  const expTime = Date.parse(`${expiresAt}T00:00:00Z`)
  const todayTime = Date.parse(`${todayIso}T00:00:00Z`)
  if (Number.isNaN(expTime) || Number.isNaN(todayTime)) return null
  return Math.round((expTime - todayTime) / 86_400_000)
}

export function getExpiryUrgency(
  item: Pick<PantryItem, 'expiresAt' | 'condition'>,
  todayIso: string = getTodayIso()
): PantryExpiryUrgency {
  if (item.condition === 'spoiled') return 'expired'
  const days = getDaysUntilExpiry(item.expiresAt, todayIso)
  if (days !== null) {
    if (days <= 0) return 'expired'
    if (days <= 3) return 'expiring_soon'
  }
  if (item.condition === 'expiring' || item.condition === 'use_soon') {
    return 'expiring_soon'
  }
  if (days !== null) return 'fresh'
  return 'none'
}

export function formatExpiryBadge(
  item: Pick<PantryItem, 'expiresAt' | 'condition'>,
  todayIso: string = getTodayIso()
): string {
  if (item.condition === 'spoiled') return 'Rusak / perlu dibuang'
  const days = getDaysUntilExpiry(item.expiresAt, todayIso)
  if (days === null) {
    return item.condition === 'use_soon'
      ? 'Segera pakai'
      : item.condition === 'expiring'
        ? 'Hampir basi'
        : 'Tanpa tanggal kadaluarsa'
  }
  if (days < 0) return `Lewat ${Math.abs(days)} hari`
  if (days === 0) return 'Kadaluarsa hari ini'
  if (days === 1) return 'Besok kadaluarsa'
  if (days <= 3) return `${days} hari lagi`
  return `±${days} hari lagi`
}

const URGENCY_RANK: Record<PantryExpiryUrgency, number> = {
  expired: 0,
  expiring_soon: 1,
  fresh: 2,
  none: 3
}

export function sortPantryItems(
  items: readonly PantryItem[],
  todayIso: string = getTodayIso()
): PantryItem[] {
  return [...items].sort((a, b) => {
    const urgDiff =
      URGENCY_RANK[getExpiryUrgency(a, todayIso)] - URGENCY_RANK[getExpiryUrgency(b, todayIso)]
    if (urgDiff !== 0) return urgDiff

    const daysA = getDaysUntilExpiry(a.expiresAt, todayIso)
    const daysB = getDaysUntilExpiry(b.expiresAt, todayIso)
    if (daysA !== null && daysB !== null && daysA !== daysB) {
      return daysA - daysB
    }
    if (daysA !== null && daysB === null) return -1
    if (daysA === null && daysB !== null) return 1

    return a.name.localeCompare(b.name, 'id')
  })
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new window.FileReader()
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      const commaIdx = result.indexOf(',')
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result)
    }
    reader.onerror = () => reject(new Error('Gagal membaca file foto untuk diproses AI.'))
    reader.readAsDataURL(blob)
  })
}

export async function prepareImageForAiVision(file: File): Promise<AiVisionImagePayload> {
  const prepared = await prepareRecipeImageUpload(file)
  const base64Data = await blobToBase64(prepared.blob)
  return {
    mimeType: prepared.contentType,
    base64Data
  }
}
