import { describe, expect, it } from 'vitest'
import timetableRaw from '@/modules/krl/data/krl-timetable.json'
import {
  buildTimetableIndex,
  findNextServiceDate,
  formatDateLabel,
  formatDuration,
  formatHeadsign,
  formatServiceTime,
  formatStationName,
  getFavoriteLabel,
  getLineOverview,
  getTripDetail,
  getLocalSeconds,
  hasServiceOnDate,
  isWeekendDate,
  isWithinValidity,
  parseTimeInput,
  previewFavoriteRoute,
  resolveStation,
  searchItineraries,
  secondsToTimeInput,
  weekdayIndex
} from '@/modules/krl/services/krlService'
import type {
  KrlFavoriteRoute,
  KrlItinerary,
  KrlTimetableData
} from '@/modules/krl/types/krl'
import {
  CHRISTMAS,
  MONDAY,
  SATURDAY,
  TUESDAY,
  fixtureIndex
} from './fixtures'

describe('kalender layanan KRL', () => {
  it('memetakan tanggal ke indeks hari Senin=0 sampai Minggu=6', () => {
    expect(weekdayIndex(MONDAY)).toBe(0)
    expect(weekdayIndex(TUESDAY)).toBe(1)
    expect(weekdayIndex(SATURDAY)).toBe(5)
    expect(weekdayIndex('bukan-tanggal')).toBeNull()
    expect(isWeekendDate(SATURDAY)).toBe(true)
    expect(isWeekendDate(MONDAY)).toBe(false)
  })

  it('menolak akhir pekan dan tanggal yang dikecualikan layanan', () => {
    expect(hasServiceOnDate(fixtureIndex, MONDAY)).toBe(true)
    expect(hasServiceOnDate(fixtureIndex, SATURDAY)).toBe(false)
    expect(hasServiceOnDate(fixtureIndex, CHRISTMAS)).toBe(true)
    expect(findNextServiceDate(fixtureIndex, SATURDAY)).toBe(MONDAY)
    expect(findNextServiceDate(fixtureIndex, CHRISTMAS)).toBe('2026-12-28')
  })

  it('memeriksa masa berlaku data', () => {
    expect(isWithinValidity(fixtureIndex, MONDAY)).toBe(true)
    expect(isWithinValidity(fixtureIndex, '2027-01-02')).toBe(false)
  })
})

describe('format tampilan KRL', () => {
  it('memformat jam layanan termasuk penanda lewat tengah malam', () => {
    expect(formatServiceTime(18600)).toBe('05:10')
    expect(formatServiceTime(86700)).toBe('00:05')
    expect(formatServiceTime(86700, true)).toBe('00:05 (+1)')
    expect(formatServiceTime(25200, true)).toBe('07:00')
  })

  it('memformat durasi perjalanan', () => {
    expect(formatDuration(25200, 27000)).toBe('30 mnt')
    expect(formatDuration(25200, 29100)).toBe('1 jam 5 mnt')
    expect(formatDuration(25200, 28800)).toBe('1 jam')
    expect(formatDuration(25200, 25230)).toBe('1 mnt')
  })

  it('mengubah nama resmi dan headsign menjadi label baca', () => {
    expect(formatStationName('UNIV. INDONESIA')).toBe('Univ. Indonesia')
    expect(formatStationName('TANJUNG PRIOK')).toBe('Tanjung Priok')
    expect(formatHeadsign(fixtureIndex, 'DELTA')).toBe('Delta')
    expect(formatHeadsign(fixtureIndex, 'KAMPUNGBANDAN VIA PSE')).toBe('Kampung Bandan via Pasar Senen')
  })

  it('membuat label rute tersimpan dari nama stasiun bila tanpa label', () => {
    const favorite: KrlFavoriteRoute = {
      id: 'fav-1',
      familyId: 'family-1',
      label: null,
      originStationId: 'AA',
      destinationStationId: 'CC',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z'
    }
    expect(getFavoriteLabel(fixtureIndex, favorite)).toBe('Alfa → Charlie')
    expect(getFavoriteLabel(fixtureIndex, { ...favorite, label: '  Kantor Ayah  ' })).toBe('Kantor Ayah')
  })

  it('membaca dan menulis waktu masukan pengguna', () => {
    expect(parseTimeInput('07:30')).toBe(27000)
    expect(parseTimeInput('7:30')).toBe(27000)
    expect(parseTimeInput('24:10')).toBeNull()
    expect(parseTimeInput('07:60')).toBeNull()
    expect(parseTimeInput('jam tujuh')).toBeNull()
    expect(secondsToTimeInput(27000)).toBe('07:30')
    expect(secondsToTimeInput(86700)).toBe('00:05')
    expect(getLocalSeconds(new Date(2026, 11, 21, 14, 5, 9))).toBe(14 * 3600 + 5 * 60 + 9)
  })

  it('memformat tanggal panjang berbahasa Indonesia', () => {
    expect(formatDateLabel(MONDAY)).toBe('Senin, 21 Desember 2026')
  })
})

describe('resolveStation', () => {
  it('menerima kode, nama lengkap, dan awalan unik', () => {
    expect(resolveStation(fixtureIndex, 'aa')?.id).toBe('AA')
    expect(resolveStation(fixtureIndex, 'Alfa')?.id).toBe('AA')
    expect(resolveStation(fixtureIndex, 'char')?.id).toBe('CC')
    expect(resolveStation(fixtureIndex, 'zz')).toBeNull()
    expect(resolveStation(fixtureIndex, '')).toBeNull()
  })
})

describe('searchItineraries', () => {
  function search(origin: string, destination: string, dateIso: string, afterSec: number, extra = {}) {
    return searchItineraries(fixtureIndex, {
      originStationId: origin,
      destinationStationId: destination,
      dateIso,
      afterSec,
      ...extra
    })
  }

  it('menampilkan perjalanan langsung dan mengabaikan keberangkatan yang sudah lewat', () => {
    const results = search('AA', 'CC', MONDAY, 6 * 3600)
    const direct = results.find((entry) => entry.legs[0]?.tripId === 'T1')
    expect(direct).toBeDefined()
    expect(direct?.kind).toBe('direct')
    expect(direct?.departSec).toBe(25200)
    expect(direct?.arriveSec).toBe(26400)
    expect(search('AA', 'CC', MONDAY, 25201).some((entry) => entry.legs[0]?.tripId === 'T1')).toBe(false)
    expect(search('AA', 'AA', MONDAY, 0)).toEqual([])
  })

  it('menyimpan satu pilihan terbaik untuk setiap menit keberangkatan', () => {
    const results = search('AA', 'BB', MONDAY, 6 * 3600)
    const atSeven = results.filter((entry) => entry.departSec === 25200)
    expect(atSeven).toHaveLength(1)
    expect(atSeven[0]?.legs[0]?.tripId).toBe('T1')
    expect(atSeven[0]?.arriveSec).toBe(25800)
  })

  it('menemukan perjalanan dengan satu transit dan menghormati jeda minimal 5 menit', () => {
    const results = search('AA', 'EE', MONDAY, 6 * 3600)
    const transfer = results.find((entry) => entry.legs.length === 2)
    expect(transfer).toBeDefined()
    expect(transfer?.kind).toBe('transfer')
    expect(transfer?.transferStationIds).toEqual(['CC'])
    expect(transfer?.legs[0]?.tripId).toBe('T1')
    expect(transfer?.legs[1]?.tripId).toBe('T4')
    expect(transfer?.arriveSec).toBe(27600)
    expect(results.some((entry) => entry.legs[1]?.tripId === 'T5')).toBe(false)
    expect(results.some((entry) => entry.legs[1]?.tripId === 'T3')).toBe(false)
  })

  it('membuang opsi transit yang kalah dari perjalanan langsung yang berangkat lebih awal', () => {
    const results = search('AA', 'CC', MONDAY, 6 * 3600)
    const viaBeta = results.filter(
      (entry) => entry.legs.length === 2 && entry.legs[0]?.alightStationId === 'BB'
    )
    expect(viaBeta).toHaveLength(0)
    expect(results.some((entry) => entry.legs[0]?.tripId === 'T9')).toBe(false)
    expect(results.some((entry) => entry.legs[0]?.tripId === 'T1')).toBe(true)
  })

  it('tetap menampilkan transit bila tiba lebih cepat daripada perjalanan langsung tercepat', () => {
    const results = search('AA', 'EE', MONDAY, 6 * 3600)
    const direct = results.find((entry) => entry.kind === 'direct')
    const transfer = results.find((entry) => entry.kind === 'transfer')
    expect(direct?.arriveSec).toBe(34200)
    expect(transfer?.arriveSec).toBe(27600)
    expect(transfer?.arriveSec ?? 0).toBeLessThan(direct?.arriveSec ?? 0)
  })

  it('memasukkan keberangkatan 24:05 sebagai perjalanan hari layanan yang sama', () => {
    const results = search('AA', 'DD', MONDAY, 23 * 3600)
    const late = results.find((entry) => entry.departSec === 86700)
    expect(late).toBeDefined()
    expect(formatServiceTime(late?.departSec ?? 0, true)).toBe('00:05 (+1)')
    expect(late?.arriveSec).toBe(87900)
  })

  it('menghormati pengecualian tanggal pada layanan fakultatif', () => {
    const regularDay = search('AA', 'DD', TUESDAY, 5 * 3600)
    expect(regularDay.some((entry) => entry.departSec === 21600)).toBe(true)
    const christmas = search('AA', 'DD', CHRISTMAS, 5 * 3600)
    expect(christmas.some((entry) => entry.departSec === 21600)).toBe(false)
    expect(christmas.some((entry) => entry.legs[0]?.tripId === 'T1')).toBe(true)
  })

  it('mengembalikan kosong pada akhir pekan dan membatasi jumlah hasil', () => {
    expect(search('AA', 'CC', SATURDAY, 0)).toEqual([])
    const limited = search('AA', 'CC', MONDAY, 0, { maxResults: 1 })
    expect(limited).toHaveLength(1)
  })

  it('mengurutkan hasil menurut waktu keberangkatan lalu waktu tiba', () => {
    const results = search('AA', 'DD', MONDAY, 0)
    for (let i = 1; i < results.length; i += 1) {
      const previous = results[i - 1] as KrlItinerary
      const current = results[i] as KrlItinerary
      expect(previous.departSec).toBeLessThanOrEqual(current.departSec)
      if (previous.departSec === current.departSec) {
        expect(previous.arriveSec).toBeLessThanOrEqual(current.arriveSec)
      }
    }
  })
})

describe('previewFavoriteRoute', () => {
  const favorite: KrlFavoriteRoute = {
    id: 'fav-1',
    familyId: 'family-1',
    label: 'Sekolah',
    originStationId: 'AA',
    destinationStationId: 'CC',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z'
  }

  it('menampilkan keberangkatan berikutnya hari ini', () => {
    const preview = previewFavoriteRoute(fixtureIndex, favorite, MONDAY, 6 * 3600, 2)
    expect(preview.serviceToday).toBe(true)
    expect(preview.itineraries.length).toBe(1)
    expect(preview.itineraries[0]?.legs[0]?.tripId).toBe('T1')
    expect(preview.nextServiceDateIso).toBeNull()
  })

  it('menyarankan tanggal layanan berikutnya bila akhir pekan atau jadwal habis', () => {
    const weekend = previewFavoriteRoute(fixtureIndex, favorite, SATURDAY, 0, 2)
    expect(weekend.serviceToday).toBe(false)
    expect(weekend.itineraries).toEqual([])
    expect(weekend.nextServiceDateIso).toBe(MONDAY)

    const afterHours = previewFavoriteRoute(fixtureIndex, favorite, MONDAY, 23 * 3600 + 3600, 2)
    expect(afterHours.itineraries).toEqual([])
    expect(afterHours.nextServiceDateIso).toBe(TUESDAY)
  })
})

describe('rute dan rangkaian', () => {
  it('merangkum pola perjalanan terpanjang lebih dahulu', () => {
    const overview = getLineOverview(fixtureIndex, 'L1')
    expect(overview?.tripCount).toBe(6)
    expect(overview?.stationCount).toBe(4)
    expect(overview?.patterns[0]?.stationIds).toEqual(['AA', 'BB', 'CC', 'DD'])
    expect(overview?.patterns[0]?.tripCount).toBe(1)
    expect(getLineOverview(fixtureIndex, 'TIDAK-ADA')).toBeNull()
  })

  it('mengembalikan detail rangkaian berurutan dengan nama stasiun terbaca', () => {
    const detail = getTripDetail(fixtureIndex, 'T1')
    expect(detail?.headsignLabel).toBe('Delta')
    expect(detail?.stops[2]?.stationName).toBe('Charlie')
    expect(detail?.stops[2]?.departureSec).toBe(26400)
    expect(getTripDetail(fixtureIndex, 'TIDAK-ADA')).toBeNull()
  })
})

describe('data jadwal KRL yang di-bundle', () => {
  const data = timetableRaw as unknown as KrlTimetableData
  const index = buildTimetableIndex(data)

  it('memiliki jumlah jalur, stasiun, dan rangkaian yang diharapkan', () => {
    expect(data.meta.dayType).toBe('weekday')
    expect(data.meta.license).toBe('CC-BY-4.0')
    expect(data.lines).toHaveLength(6)
    expect(data.stations).toHaveLength(94)
    expect(data.trips).toHaveLength(1139)
  })

  it('setiap perhentian merujuk stasiun dan layanan yang ada dengan waktu naik monoton', () => {
    for (const trip of data.trips) {
      expect(data.services[trip.serviceId], trip.id).toBeDefined()
      expect(index.lineById.has(trip.lineId), trip.id).toBe(true)
      const seen = new Set<string>()
      let previousDeparture = -1
      for (const stop of trip.stops) {
        expect(index.stationById.has(stop[0]), `${trip.id}:${stop[0]}`).toBe(true)
        expect(seen.has(stop[0]), trip.id).toBe(false)
        seen.add(stop[0])
        expect(stop[1]).toBeGreaterThanOrEqual(previousDeparture)
        expect(stop[2]).toBeGreaterThanOrEqual(stop[1])
        previousDeparture = stop[2]
      }
    }
  })

  it('mencari rute nyata pada data aktual: Manggarai ke Bogor dan Bogor ke Bekasi', () => {
    const direct = searchItineraries(index, {
      originStationId: 'MRI',
      destinationStationId: 'BOO',
      dateIso: MONDAY,
      afterSec: 7 * 3600,
      maxResults: 5
    })
    expect(direct.length).toBeGreaterThan(0)
    expect(direct[0]?.kind).toBe('direct')
    expect(direct[0]?.legs[0]?.lineId).toBe('BOGOR')
    expect(direct[0]?.departSec).toBeGreaterThanOrEqual(7 * 3600)

    const transfer = searchItineraries(index, {
      originStationId: 'BOO',
      destinationStationId: 'BKS',
      dateIso: MONDAY,
      afterSec: 7 * 3600,
      maxResults: 5
    })
    expect(transfer.length).toBeGreaterThan(0)
    expect(transfer.some((entry) => entry.kind === 'transfer')).toBe(true)
  })

  it('menolak akhir pekan tetapi menerima hari kerja untuk data aktual', () => {
    expect(hasServiceOnDate(index, MONDAY)).toBe(true)
    expect(hasServiceOnDate(index, SATURDAY)).toBe(false)
    expect(findNextServiceDate(index, SATURDAY)).toBe(MONDAY)
  })
})