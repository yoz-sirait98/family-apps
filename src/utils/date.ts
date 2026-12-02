const MS_PER_DAY = 86_400_000

export const ID_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember'
] as const

export const ID_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des'
] as const

export const ID_WEEKDAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'] as const

/** Parse tanggal kalender YYYY-MM-DD ke tengah malam UTC; null bila format atau tanggal tidak valid. */
export function parseIsoDate(iso: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const time = Date.UTC(year, month - 1, day)
  const date = new Date(time)
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null
  }
  return time
}

export function isValidIsoDate(iso: string): boolean {
  return parseIsoDate(iso) !== null
}

export function toIsoDate(time: number): string {
  const date = new Date(time)
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** Tanggal hari ini menurut jam lokal pengguna, bukan UTC, agar pergantian hari terasa benar. */
export function getTodayIso(now: Date = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function addDays(iso: string, days: number): string {
  const time = parseIsoDate(iso)
  if (time === null) return iso
  return toIsoDate(time + days * MS_PER_DAY)
}

export function diffDays(fromIso: string, toIso: string): number {
  const from = parseIsoDate(fromIso)
  const to = parseIsoDate(toIso)
  if (from === null || to === null) return 0
  return Math.round((to - from) / MS_PER_DAY)
}

export function formatMediumDate(iso: string): string {
  const time = parseIsoDate(iso)
  if (time === null) return iso
  const date = new Date(time)
  return `${date.getUTCDate()} ${ID_MONTHS_SHORT[date.getUTCMonth()]} ${date.getUTCFullYear()}`
}
