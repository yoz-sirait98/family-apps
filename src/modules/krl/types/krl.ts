/** Tipe data dan kontrak Modul Kereta KRL (Commuter Line Jabodetabek). */

export type KrlDayType = 'weekday' | 'weekend' | 'all'

export interface KrlMeta {
  version: number
  source: string
  sourceUrl: string
  attribution: string
  license: string
  capturedOn: string
  validFrom: string
  validUntil: string
  timezone: string
  dayType: KrlDayType
}

export interface KrlService {
  /** Indeks hari Senin (0) sampai Minggu (6); nilai 1 berarti layanan beroperasi. */
  weekdays: number[]
  /** Tanggal ISO (YYYY-MM-DD) yang dikecualikan dari layanan ini. */
  removedOn: string[]
}

export interface KrlLine {
  id: string
  short: string
  name: string
  /** Warna resmi jalur untuk penanda wayfinding, bukan warna teks. */
  color: string
  textColor: string
}

export interface KrlStation {
  id: string
  name: string
}

/**
 * [kode stasiun, detik tiba, detik berangkat].
 * Detik dihitung dari 00:00 hari layanan dan boleh melewati 86400 (GTFS 24:xx).
 */
export type KrlStopTime = [stationId: string, arrivalSec: number, departureSec: number]

export interface KrlTrip {
  id: string
  lineId: string
  headsign: string
  serviceId: string
  stops: KrlStopTime[]
}

export interface KrlTimetableData {
  meta: KrlMeta
  services: Record<string, KrlService>
  lines: KrlLine[]
  stations: KrlStation[]
  trips: KrlTrip[]
}

export interface KrlFavoriteRoute {
  id: string
  familyId: string
  label: string | null
  originStationId: string
  destinationStationId: string
  createdAt: string
  updatedAt: string
}

export interface SaveKrlFavoriteInput {
  originStationId: string
  destinationStationId: string
  label?: string | null | undefined
}

export interface KrlItineraryLeg {
  tripId: string
  lineId: string
  headsign: string
  boardStationId: string
  alightStationId: string
  /** Detik diukur dari awal hari layanan tanggal pencarian, boleh >= 86400. */
  departSec: number
  arriveSec: number
}

export interface KrlItinerary {
  kind: 'direct' | 'transfer'
  legs: KrlItineraryLeg[]
  departSec: number
  arriveSec: number
  transferStationIds: string[]
}

export interface KrlSearchQuery {
  originStationId: string
  destinationStationId: string
  /** Tanggal kalender yang dipakai sebagai hari layanan. */
  dateIso: string
  /** Waktu "berangkat mulai" dalam detik sejak 00:00 (0..86399). */
  afterSec: number
  maxTransfers?: number
  transferBufferSec?: number
  maxResults?: number
}

/** Pilihan yang sudah divalidasi dan dikirim form pencarian ke halaman. */
export interface KrlSearchSelection {
  originStationId: string
  destinationStationId: string
  dateIso: string
  afterSec: number
}

/** Nilai awal form pencarian jadwal. */
export interface KrlSearchFormInitial {
  originQuery?: string
  destinationQuery?: string
  dateIso?: string
  timeText?: string
}

export interface KrlLinePattern {
  stationIds: string[]
  tripCount: number
}

export interface KrlLineOverview {
  line: KrlLine
  tripCount: number
  stationCount: number
  /** Pola perjalanan diurutkan dari jumlah perhentian terbanyak, lalu frekuensi. */
  patterns: KrlLinePattern[]
}

export interface KrlTripStopDetail {
  stationId: string
  stationName: string
  arrivalSec: number
  departureSec: number
}

export interface KrlTripDetail {
  trip: KrlTrip
  line: KrlLine
  headsignLabel: string
  stops: KrlTripStopDetail[]
}
