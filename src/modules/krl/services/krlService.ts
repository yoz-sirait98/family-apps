/**
 * Logika murni Modul Kereta KRL. Tidak bergantung pada Vue maupun Supabase,
 * sehingga seluruh perhitungan jadwal dapat diuji tanpa browser.
 *
 * Design Read modul: utilitas keberangkatan harian untuk keluarga, gaya tenang
 * dan fungsional mengikuti token aplikasi, dial ENERGY 1 / RHYTHM 2 / MOTION 1.
 *
 * Model waktu mengikuti GTFS: satu hari layanan dimulai 00:00 dan waktu boleh
 * melewati 24:00 (mis. 24:43 berarti 00:43 keesokan hari). Semua perhitungan
 * memakai detik sejak 00:00 hari layanan tersebut.
 */
import { ID_MONTHS, ID_WEEKDAYS, addDays, parseIsoDate } from '@/utils/date'
import type {
  KrlFavoriteRoute,
  KrlItinerary,
  KrlItineraryLeg,
  KrlLine,
  KrlLineOverview,
  KrlLinePattern,
  KrlSearchQuery,
  KrlService,
  KrlStation,
  KrlTimetableData,
  KrlTrip,
  KrlTripDetail
} from '@/modules/krl/types/krl'

export const DAY_SECONDS = 86_400
export const KRL_DEFAULT_TRANSFER_BUFFER_SEC = 5 * 60
export const KRL_DEFAULT_MAX_RESULTS = 24

export interface KrlDepartureEntry {
  tripIndex: number
  stopIndex: number
  departSec: number
}

export interface KrlTimetableIndex {
  data: KrlTimetableData
  stationById: Map<string, KrlStation>
  stationByName: Map<string, KrlStation>
  stationByNameCompact: Map<string, KrlStation>
  stationsSorted: KrlStation[]
  lineById: Map<string, KrlLine>
  tripById: Map<string, KrlTrip>
  /** Map indeks perhentian (stasiun -> urutan) untuk setiap trip, sejajar dengan data.trips. */
  stopIndexByTrip: Map<string, number>[]
  /** Daftar keberangkatan per stasiun, terurut menaik berdasarkan departSec. */
  departuresByStation: Map<string, KrlDepartureEntry[]>
  tripsByLine: Map<string, KrlTrip[]>
}

function compactStationName(name: string): string {
  return name.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

export function buildTimetableIndex(data: KrlTimetableData): KrlTimetableIndex {
  const stationById = new Map<string, KrlStation>()
  const stationByName = new Map<string, KrlStation>()
  const stationByNameCompact = new Map<string, KrlStation>()
  for (const station of data.stations) {
    stationById.set(station.id, station)
    stationByName.set(station.name.toUpperCase(), station)
    stationByNameCompact.set(compactStationName(station.name), station)
  }
  const stationsSorted = [...data.stations].sort((a, b) => a.name.localeCompare(b.name, 'id'))

  const lineById = new Map(data.lines.map((line) => [line.id, line]))
  const tripById = new Map(data.trips.map((trip) => [trip.id, trip]))
  const stopIndexByTrip: Map<string, number>[] = []
  const departuresByStation = new Map<string, KrlDepartureEntry[]>()
  const tripsByLine = new Map<string, KrlTrip[]>()

  data.trips.forEach((trip, tripIndex) => {
    const indexMap = new Map<string, number>()
    trip.stops.forEach((stop, stopIndex) => {
      indexMap.set(stop[0], stopIndex)
      const entries = departuresByStation.get(stop[0]) ?? []
      entries.push({ tripIndex, stopIndex, departSec: stop[2] })
      departuresByStation.set(stop[0], entries)
    })
    stopIndexByTrip.push(indexMap)

    const lineTrips = tripsByLine.get(trip.lineId) ?? []
    lineTrips.push(trip)
    tripsByLine.set(trip.lineId, lineTrips)
  })

  for (const entries of departuresByStation.values()) {
    entries.sort((a, b) => a.departSec - b.departSec || a.tripIndex - b.tripIndex)
  }

  return {
    data,
    stationById,
    stationByName,
    stationByNameCompact,
    stationsSorted,
    lineById,
    tripById,
    stopIndexByTrip,
    departuresByStation,
    tripsByLine
  }
}

/* -------------------------------------------------------------------------- */
/* Kalender layanan                                                           */
/* -------------------------------------------------------------------------- */

/** Indeks hari Senin (0) sampai Minggu (6) untuk tanggal YYYY-MM-DD; null bila tidak valid. */
export function weekdayIndex(dateIso: string): number | null {
  const time = parseIsoDate(dateIso)
  if (time === null) return null
  return (new Date(time).getUTCDay() + 6) % 7
}

export function isWeekendDate(dateIso: string): boolean {
  const index = weekdayIndex(dateIso)
  return index !== null && index >= 5
}

export function isServiceActiveOn(service: KrlService, dateIso: string): boolean {
  const index = weekdayIndex(dateIso)
  if (index === null) return false
  if (service.weekdays[index] !== 1) return false
  return !service.removedOn.includes(dateIso)
}

export function hasServiceOnDate(index: KrlTimetableIndex, dateIso: string): boolean {
  for (const service of Object.values(index.data.services)) {
    if (isServiceActiveOn(service, dateIso)) return true
  }
  return false
}

/** Tanggal berikutnya (mulai besok) yang memiliki layanan, maksimal dicari 21 hari ke depan. */
export function findNextServiceDate(index: KrlTimetableIndex, fromIso: string): string | null {
  let candidate = addDays(fromIso, 1)
  for (let offset = 1; offset <= 21; offset += 1) {
    if (hasServiceOnDate(index, candidate)) return candidate
    candidate = addDays(candidate, 1)
  }
  return null
}

export function isWithinValidity(index: KrlTimetableIndex, dateIso: string): boolean {
  const { validFrom, validUntil } = index.data.meta
  return dateIso >= validFrom && dateIso <= validUntil
}

/* -------------------------------------------------------------------------- */
/* Format tampilan                                                            */
/* -------------------------------------------------------------------------- */

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** Jam dari detik hari layanan; `withDayOffset` menambahkan penanda (+1) untuk 24:xx. */
export function formatServiceTime(seconds: number, withDayOffset = false): string {
  const normalized = ((seconds % DAY_SECONDS) + DAY_SECONDS) % DAY_SECONDS
  const hours = Math.floor(normalized / 3600)
  const minutes = Math.floor((normalized % 3600) / 60)
  const text = `${pad2(hours)}:${pad2(minutes)}`
  if (!withDayOffset) return text
  const dayOffset = Math.floor(seconds / DAY_SECONDS)
  return dayOffset > 0 ? `${text} (+${dayOffset})` : text
}

export function formatDuration(fromSec: number, toSec: number): string {
  const totalMinutes = Math.max(1, Math.round((toSec - fromSec) / 60))
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours === 0) return `${minutes} mnt`
  if (minutes === 0) return `${hours} jam`
  return `${hours} jam ${minutes} mnt`
}

/** Mengubah nama stasiun resmi (huruf kapital) menjadi label baca biasa. */
export function formatStationName(name: string): string {
  return name
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

export function formatDateLabel(dateIso: string): string {
  const time = parseIsoDate(dateIso)
  if (time === null) return dateIso
  const date = new Date(time)
  const weekday = ID_WEEKDAYS[(date.getUTCDay() + 6) % 7] ?? ''
  const month = ID_MONTHS[date.getUTCMonth()] ?? ''
  return `${weekday}, ${date.getUTCDate()} ${month} ${date.getUTCFullYear()}`
}

const HEADSIGN_ALIASES: Record<string, string> = {
  KAMPUNGBANDAN: 'Kampung Bandan',
  'KAMPUNGBANDAN VIA PSE': 'Kampung Bandan via Pasar Senen',
  'KAMPUNGBANDAN VIA MRI': 'Kampung Bandan via Manggarai',
  TANJUNGPRIUK: 'Tanjung Priok'
}

export function formatHeadsign(index: KrlTimetableIndex, headsign: string): string {
  const key = headsign.trim().toUpperCase()
  const alias = HEADSIGN_ALIASES[key]
  if (alias) return alias
  const station = index.stationByNameCompact.get(compactStationName(key))
  if (station) return formatStationName(station.name)
  return formatStationName(key)
}

export function getFavoriteLabel(index: KrlTimetableIndex, favorite: KrlFavoriteRoute): string {
  const label = favorite.label?.trim()
  if (label) return label
  const origin = index.stationById.get(favorite.originStationId)
  const destination = index.stationById.get(favorite.destinationStationId)
  const originLabel = origin ? formatStationName(origin.name) : favorite.originStationId
  const destinationLabel = destination ? formatStationName(destination.name) : favorite.destinationStationId
  return `${originLabel} → ${destinationLabel}`
}

/* -------------------------------------------------------------------------- */
/* Waktu masukan pengguna                                                     */
/* -------------------------------------------------------------------------- */

/** Menerima "07:30" atau "7:30"; mengembalikan detik sejak 00:00 atau null bila tidak valid. */
export function parseTimeInput(input: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(input.trim())
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null
  return hours * 3600 + minutes * 60
}

export function secondsToTimeInput(seconds: number): string {
  const normalized = ((Math.floor(seconds) % DAY_SECONDS) + DAY_SECONDS) % DAY_SECONDS
  return `${pad2(Math.floor(normalized / 3600))}:${pad2(Math.floor((normalized % 3600) / 60))}`
}

/** Detik jam lokal untuk "berangkat mulai sekarang". */
export function getLocalSeconds(now: Date = new Date()): number {
  return now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()
}

/* -------------------------------------------------------------------------- */
/* Stasiun                                                                    */
/* -------------------------------------------------------------------------- */

/** Cocokkan kode (MRI), nama lengkap (MANGGARAI), label "Manggarai (MRI)", atau awalan unik. */
export function resolveStation(index: KrlTimetableIndex, raw: string): KrlStation | null {
  const query = raw.trim().toUpperCase().replace(/\s+/g, ' ')
  if (!query) return null

  // Label datalist berbentuk "NAMA (KODE)".
  const labeled = /^(.+?)\s*\(([A-Z0-9]{2,4})\)$/.exec(query)
  if (labeled) {
    const byLabelCode = index.stationById.get(labeled[2] ?? '')
    if (byLabelCode) return byLabelCode
  }

  const byId = index.stationById.get(query)
  if (byId) return byId

  const byName = index.stationByName.get(query)
  if (byName) return byName

  const byCompact = index.stationByNameCompact.get(query.replace(/[^A-Z0-9]/g, ''))
  if (byCompact) return byCompact

  const prefixMatches = index.stationsSorted.filter(
    (station) => station.name.startsWith(query) || station.id.startsWith(query)
  )
  if (prefixMatches.length === 1) return prefixMatches[0] ?? null

  const containsMatches = index.stationsSorted.filter((station) => station.name.includes(query))
  if (containsMatches.length === 1) return containsMatches[0] ?? null

  return null
}

/** Label saran stasiun yang ditampilkan di datalist, sekaligus dapat dibaca balik oleh resolveStation. */
export function stationOptionLabel(station: KrlStation): string {
  return `${formatStationName(station.name)} (${station.id})`
}

/* -------------------------------------------------------------------------- */
/* Pencarian perjalanan                                                       */
/* -------------------------------------------------------------------------- */

function lowerBoundDeparture(entries: KrlDepartureEntry[], thresholdSec: number): number {
  let low = 0
  let high = entries.length
  while (low < high) {
    const mid = (low + high) >> 1
    const value = entries[mid]
    if (value && value.departSec < thresholdSec) {
      low = mid + 1
    } else {
      high = mid
    }
  }
  return low
}

function isPreferredItinerary(candidate: KrlItinerary, current: KrlItinerary): boolean {
  if (candidate.arriveSec !== current.arriveSec) return candidate.arriveSec < current.arriveSec
  if (candidate.kind !== current.kind) return candidate.kind === 'direct'
  if (candidate.legs.length !== current.legs.length) return candidate.legs.length < current.legs.length
  const candidateKey = candidate.legs.map((leg) => `${leg.tripId}:${leg.boardStationId}`).join('|')
  const currentKey = current.legs.map((leg) => `${leg.tripId}:${leg.boardStationId}`).join('|')
  return candidateKey < currentKey
}

interface FirstLegCandidate {
  transferStationId: string
  departSec: number
  arriveSec: number
  tripIndex: number
}

interface Leg2SuffixEntry {
  arriveSec: number
  entryIndex: number
}

/**
 * Mencari perjalanan dari stasiun asal ke tujuan pada satu hari layanan.
 * Hasil berupa daftar keberangkatan terurut (satu pilihan terbaik per menit
 * keberangkatan), maksimal 1 transit dengan minimal 5 menit perpindahan.
 */
export function searchItineraries(index: KrlTimetableIndex, query: KrlSearchQuery): KrlItinerary[] {
  const { originStationId, destinationStationId, dateIso } = query
  if (originStationId === destinationStationId) return []
  if (!index.stationById.has(originStationId) || !index.stationById.has(destinationStationId)) return []
  if (!hasServiceOnDate(index, dateIso)) return []

  const afterSec = Math.max(0, query.afterSec)
  const maxTransfers = query.maxTransfers ?? 1
  const transferBufferSec = query.transferBufferSec ?? KRL_DEFAULT_TRANSFER_BUFFER_SEC
  const maxResults = Math.max(1, query.maxResults ?? KRL_DEFAULT_MAX_RESULTS)

  const activeServices = new Set<string>()
  for (const [serviceId, service] of Object.entries(index.data.services)) {
    if (isServiceActiveOn(service, dateIso)) activeServices.add(serviceId)
  }

  const trips = index.data.trips
  const candidates = new Map<number, KrlItinerary>()

  function consider(itinerary: KrlItinerary): void {
    const current = candidates.get(itinerary.departSec)
    if (!current || isPreferredItinerary(itinerary, current)) {
      candidates.set(itinerary.departSec, itinerary)
    }
  }

  // 1) Perjalanan langsung pada satu rangkaian.
  for (let tripIndex = 0; tripIndex < trips.length; tripIndex += 1) {
    const trip = trips[tripIndex]
    if (!trip || !activeServices.has(trip.serviceId)) continue
    const stopIndex = index.stopIndexByTrip[tripIndex]
    if (!stopIndex) continue

    const seqOrigin = stopIndex.get(originStationId)
    const seqDestination = stopIndex.get(destinationStationId)
    if (seqOrigin === undefined || seqDestination === undefined || seqOrigin >= seqDestination) continue

    const originStop = trip.stops[seqOrigin]
    const destinationStop = trip.stops[seqDestination]
    if (!originStop || !destinationStop) continue
    if (originStop[2] < afterSec) continue

    const leg: KrlItineraryLeg = {
      tripId: trip.id,
      lineId: trip.lineId,
      headsign: trip.headsign,
      boardStationId: originStationId,
      alightStationId: destinationStationId,
      departSec: originStop[2],
      arriveSec: destinationStop[1]
    }
    consider({
      kind: 'direct',
      legs: [leg],
      departSec: originStop[2],
      arriveSec: destinationStop[1],
      transferStationIds: []
    })
  }

  // 2) Satu transit: leg pertama dari asal ke stasiun transit, leg kedua ke tujuan.
  if (maxTransfers >= 1) {
    const firstLegs = new Map<string, FirstLegCandidate>()

    for (let tripIndex = 0; tripIndex < trips.length; tripIndex += 1) {
      const trip = trips[tripIndex]
      if (!trip || !activeServices.has(trip.serviceId)) continue
      const stopIndex = index.stopIndexByTrip[tripIndex]
      if (!stopIndex) continue

      const seqOrigin = stopIndex.get(originStationId)
      if (seqOrigin === undefined) continue
      const departSec = trip.stops[seqOrigin]?.[2]
      if (departSec === undefined || departSec < afterSec) continue

      for (let stopIdx = seqOrigin + 1; stopIdx < trip.stops.length; stopIdx += 1) {
        const stop = trip.stops[stopIdx]
        if (!stop) continue
        const stationId = stop[0]
        if (stationId === originStationId || stationId === destinationStationId) continue

        const key = `${stationId}|${departSec}`
        const existing = firstLegs.get(key)
        const arriveSec = stop[1]
        if (!existing || arriveSec < existing.arriveSec) {
          firstLegs.set(key, { transferStationId: stationId, departSec, arriveSec, tripIndex })
        }
      }
    }

    // Untuk setiap stasiun transit: precompute "tiba paling awal di tujuan" untuk setiap
    // kemungkinan waktu keberangkatan leg kedua (suffix minimum atas daftar keberangkatan).
    const leg2Cache = new Map<string, { entries: KrlDepartureEntry[]; suffix: (Leg2SuffixEntry | null)[] }>()

    function getLeg2(transferStationId: string): { entries: KrlDepartureEntry[]; suffix: (Leg2SuffixEntry | null)[] } | null {
      const cached = leg2Cache.get(transferStationId)
      if (cached) return cached

      const entries: KrlDepartureEntry[] | undefined = index.departuresByStation.get(transferStationId)
      if (!entries || entries.length === 0) return null

      const suffix: (Leg2SuffixEntry | null)[] = new Array(entries.length).fill(null)
      let best: Leg2SuffixEntry | null = null
      for (let i = entries.length - 1; i >= 0; i -= 1) {
        const entry: KrlDepartureEntry | undefined = entries[i]
        if (entry) {
          const trip: KrlTrip | undefined = trips[entry.tripIndex]
          if (trip && activeServices.has(trip.serviceId)) {
            const stopIndex: Map<string, number> | undefined = index.stopIndexByTrip[entry.tripIndex]
            const seqDestination = stopIndex?.get(destinationStationId)
            if (seqDestination !== undefined && seqDestination > entry.stopIndex) {
              const arriveSec = trip.stops[seqDestination]?.[1]
              if (arriveSec !== undefined && (best === null || arriveSec < best.arriveSec)) {
                best = { arriveSec, entryIndex: i }
              }
            }
          }
        }
        suffix[i] = best
      }

      const computed = { entries, suffix }
      leg2Cache.set(transferStationId, computed)
      return computed
    }

    for (const firstLeg of firstLegs.values()) {
      const leg2 = getLeg2(firstLeg.transferStationId)
      if (!leg2) continue

      const earliestSecondDeparture = firstLeg.arriveSec + transferBufferSec
      const startIndex = lowerBoundDeparture(leg2.entries, earliestSecondDeparture)
      const bestFromStart = leg2.suffix[startIndex] ?? null
      if (!bestFromStart) continue

      const secondEntry = leg2.entries[bestFromStart.entryIndex]
      if (!secondEntry) continue
      const secondTrip = trips[secondEntry.tripIndex]
      if (!secondTrip) continue
      const firstTrip = trips[firstLeg.tripIndex]
      if (!firstTrip) continue

      const legs: KrlItineraryLeg[] = [
        {
          tripId: firstTrip.id,
          lineId: firstTrip.lineId,
          headsign: firstTrip.headsign,
          boardStationId: originStationId,
          alightStationId: firstLeg.transferStationId,
          departSec: firstLeg.departSec,
          arriveSec: firstLeg.arriveSec
        },
        {
          tripId: secondTrip.id,
          lineId: secondTrip.lineId,
          headsign: secondTrip.headsign,
          boardStationId: firstLeg.transferStationId,
          alightStationId: destinationStationId,
          departSec: secondEntry.departSec,
          arriveSec: bestFromStart.arriveSec
        }
      ]

      consider({
        kind: 'transfer',
        legs,
        departSec: firstLeg.departSec,
        arriveSec: bestFromStart.arriveSec,
        transferStationIds: [firstLeg.transferStationId]
      })
    }
  }

  const allCandidates = [...candidates.values()]
  const directCandidates = allCandidates.filter((entry) => entry.kind === 'direct')
  // Saat ada perjalanan langsung, daftar fokus pada direct; transit hanya dipertahankan
  // bila tiba lebih cepat daripada perjalanan langsung tercepat.
  let filtered = allCandidates
  if (directCandidates.length > 0) {
    const earliestDirectArrival = Math.min(...directCandidates.map((entry) => entry.arriveSec))
    filtered = allCandidates.filter(
      (entry) => entry.kind === 'direct' || entry.arriveSec <= earliestDirectArrival
    )
  }

  return filtered
    .sort((a, b) => a.departSec - b.departSec || a.arriveSec - b.arriveSec || a.legs.length - b.legs.length)
    .slice(0, maxResults)
}

export interface KrlFavoritePreview {
  /** Perkiraan keberangkatan berikutnya hari ini; kosong bila tidak ada layanan lagi. */
  itineraries: KrlItinerary[]
  /** False bila tanggal hari ini tidak memiliki layanan (mis. akhir pekan). */
  serviceToday: boolean
  /** Tanggal layanan berikutnya bila hari ini tidak ada keberangkatan tersisa. */
  nextServiceDateIso: string | null
}

export function previewFavoriteRoute(
  index: KrlTimetableIndex,
  favorite: KrlFavoriteRoute,
  todayIso: string,
  nowSec: number,
  limit = 2
): KrlFavoritePreview {
  const serviceToday = hasServiceOnDate(index, todayIso)
  const itineraries = serviceToday
    ? searchItineraries(index, {
        originStationId: favorite.originStationId,
        destinationStationId: favorite.destinationStationId,
        dateIso: todayIso,
        afterSec: nowSec,
        maxTransfers: 1,
        maxResults: limit
      })
    : []
  return {
    itineraries,
    serviceToday,
    nextServiceDateIso: itineraries.length === 0 ? findNextServiceDate(index, todayIso) : null
  }
}

/* -------------------------------------------------------------------------- */
/* Rute dan rangkaian                                                         */
/* -------------------------------------------------------------------------- */

export function getLineOverview(index: KrlTimetableIndex, lineId: string): KrlLineOverview | null {
  const line = index.lineById.get(lineId)
  if (!line) return null
  const trips = index.tripsByLine.get(lineId) ?? []

  const patternMap = new Map<string, KrlLinePattern>()
  const servedStations = new Set<string>()
  for (const trip of trips) {
    const stationIds = trip.stops.map((stop) => stop[0])
    stationIds.forEach((stationId) => servedStations.add(stationId))
    const key = stationIds.join('-')
    const existing = patternMap.get(key)
    if (existing) {
      existing.tripCount += 1
    } else {
      patternMap.set(key, { stationIds, tripCount: 1 })
    }
  }

  const patterns = [...patternMap.values()].sort(
    (a, b) => b.stationIds.length - a.stationIds.length || b.tripCount - a.tripCount
  )

  return {
    line,
    tripCount: trips.length,
    stationCount: servedStations.size,
    patterns
  }
}

export function getTripDetail(index: KrlTimetableIndex, tripId: string): KrlTripDetail | null {
  const trip = index.tripById.get(tripId)
  if (!trip) return null
  const line = index.lineById.get(trip.lineId)
  if (!line) return null

  const stops = trip.stops.map((stop) => {
    const station = index.stationById.get(stop[0])
    return {
      stationId: stop[0],
      stationName: station ? formatStationName(station.name) : stop[0],
      arrivalSec: stop[1],
      departureSec: stop[2]
    }
  })

  return {
    trip,
    line,
    headsignLabel: formatHeadsign(index, trip.headsign),
    stops
  }
}
