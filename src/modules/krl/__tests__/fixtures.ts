import { buildTimetableIndex } from '@/modules/krl/services/krlService'
import type {
  KrlFavoriteRoute,
  KrlLine,
  KrlService,
  KrlTimetableData,
  KrlTrip
} from '@/modules/krl/types/krl'

export const MONDAY = '2026-12-21'
export const TUESDAY = '2026-12-22'
export const SATURDAY = '2026-12-19'
export const CHRISTMAS = '2026-12-25'

const WEEKDAY_SERVICE: KrlService = { weekdays: [1, 1, 1, 1, 1, 0, 0], removedOn: [] }

function t(stationId: string, arrivalSec: number, departureSec = arrivalSec): [string, number, number] {
  return [stationId, arrivalSec, departureSec]
}

const LINES: KrlLine[] = [
  { id: 'L1', short: 'S', name: 'Line Satu', color: '#E30A16', textColor: '#FFFFFF' },
  { id: 'L2', short: 'D', name: 'Line Dua', color: '#0084D8', textColor: '#FFFFFF' }
]

function makeTrips(): KrlTrip[] {
  return [
    // Rangkaian utama A -> D lewat B dan C, berangkat 07:00.
    {
      id: 'T1',
      lineId: 'L1',
      headsign: 'DELTA',
      serviceId: 'WD',
      stops: [t('AA', 25200), t('BB', 25800), t('CC', 26400), t('DD', 27000)]
    },
    // Arah balik D -> A mulai 07:40.
    {
      id: 'T2',
      lineId: 'L1',
      headsign: 'ALFA',
      serviceId: 'WD',
      stops: [t('DD', 27600), t('CC', 28200), t('BB', 28800), t('AA', 29400)]
    },
    // Leg kedua C -> E. T3 terlalu cepat untuk transit 5 menit, T5 pas 2 menit, T4 memenuhi 6 menit.
    { id: 'T3', lineId: 'L2', headsign: 'ECHO', serviceId: 'WD', stops: [t('CC', 26640), t('EE', 27600)] },
    { id: 'T5', lineId: 'L2', headsign: 'ECHO', serviceId: 'WD', stops: [t('CC', 26520), t('EE', 27300)] },
    { id: 'T4', lineId: 'L2', headsign: 'ECHO', serviceId: 'WD', stops: [t('CC', 26760), t('EE', 27600)] },
    // Rangkaian 07:00 kedua yang lebih lambat ke B, harus kalah dari T1 pada menit keberangkatan yang sama.
    {
      id: 'T8',
      lineId: 'L1',
      headsign: 'BETA',
      serviceId: 'WD',
      stops: [t('AA', 25200), t('BB', 26100)]
    },
    // Alternatif 07:05 ke B lalu transit ke C pukul 07:21; kalah dari T1 yang langsung tiba 07:20.
    {
      id: 'T10',
      lineId: 'L1',
      headsign: 'BETA',
      serviceId: 'WD',
      stops: [t('AA', 25500), t('BB', 26100)]
    },
    { id: 'T9', lineId: 'L2', headsign: 'CHARLIE', serviceId: 'WD', stops: [t('BB', 26460), t('CC', 29100)] },
    // Perjalanan langsung lambat 08:00-09:30; transit 07:00-07:40 tetap lebih cepat dan dipertahankan.
    { id: 'T11', lineId: 'L2', headsign: 'ECHO', serviceId: 'WD', stops: [t('AA', 28800), t('EE', 34200)] },
    // Keberangkatan lewat tengah malam (GTFS 24:05) ke D.
    {
      id: 'T6',
      lineId: 'L1',
      headsign: 'DELTA',
      serviceId: 'WD',
      stops: [t('AA', 86700), t('DD', 87900)]
    },
    // Trip fakultatif 06:00 yang dikecualikan pada 25 Desember.
    {
      id: 'T7',
      lineId: 'L1',
      headsign: 'DELTA',
      serviceId: 'FAK',
      stops: [t('AA', 21600), t('DD', 22500)]
    }
  ]
}

export function makeFixture(): KrlTimetableData {
  return {
    meta: {
      version: 1,
      source: 'fixture',
      sourceUrl: 'https://example.test',
      attribution: 'fixture',
      license: 'CC-BY-4.0',
      capturedOn: '2026-09-17',
      validFrom: '2026-09-17',
      validUntil: '2026-12-31',
      timezone: 'Asia/Jakarta',
      dayType: 'weekday'
    },
    services: {
      WD: WEEKDAY_SERVICE,
      FAK: { weekdays: [1, 1, 1, 1, 1, 0, 0], removedOn: [CHRISTMAS] }
    },
    lines: LINES,
    stations: [
      { id: 'AA', name: 'ALFA' },
      { id: 'BB', name: 'BETA' },
      { id: 'CC', name: 'CHARLIE' },
      { id: 'DD', name: 'DELTA' },
      { id: 'EE', name: 'ECHO' }
    ],
    trips: makeTrips()
  }
}

export const fixtureIndex = buildTimetableIndex(makeFixture())

export function makeFavorite(overrides: Partial<KrlFavoriteRoute> = {}): KrlFavoriteRoute {
  return {
    id: 'fav-1',
    familyId: 'family-1',
    label: null,
    originStationId: 'AA',
    destinationStationId: 'CC',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides
  }
}
