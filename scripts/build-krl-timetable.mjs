#!/usr/bin/env node
/**
 * Mengubah GTFS KRL Commuter Line (rilis open-krl/pipeline v0.1.0) menjadi satu
 * berkas jadwal ringkas yang di-bundle ke modul Kereta KRL.
 *
 * Sumber: https://github.com/open-krl/pipeline/releases/tag/v0.1.0 (krl_gtfs_v1.zip)
 * Lisensi data: CC-BY-4.0, atribusi wajib (lihat src/modules/krl/data/NOTICE.md).
 *
 * Pemakaian:
 *   node scripts/build-krl-timetable.mjs <folder-gtfs>
 *
 * <folder-gtfs> berisi agency.txt, routes.txt, stops.txt, trips.txt,
 * stop_times.txt, calendar.txt, calendar_dates.txt hasil ekstrak krl_gtfs_v1.zip.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const gtfsDir = process.argv[2]
if (!gtfsDir) {
  console.error('Pakai: node scripts/build-krl-timetable.mjs <folder-gtfs>')
  process.exit(1)
}

const outFile = resolve(
  process.cwd(),
  'src/modules/krl/data/krl-timetable.json'
)

/** Parser CSV sederhana yang mendukung tanda kutip dan baris CRLF. */
function parseCsv(text) {
  const cleanText = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < cleanText.length; i += 1) {
    const ch = cleanText[i]
    if (inQuotes) {
      if (ch === '"') {
        if (cleanText[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (ch !== '\r') {
      field += ch
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  const nonEmpty = rows.filter((r) => r.length > 1 || (r.length === 1 && r[0].trim() !== ''))
  const header = nonEmpty[0].map((h) => h.trim())
  return nonEmpty.slice(1).map((r) =>
    Object.fromEntries(header.map((key, idx) => [key, (r[idx] ?? '').trim()]))
  )
}

function readCsv(name) {
  return parseCsv(readFileSync(join(gtfsDir, name), 'utf8'))
}

/** Waktu GTFS disimpan sebagai detik sejak tengah malam hari layanan (boleh >= 24 jam). */
function toSeconds(time) {
  const match = /^(\d{1,2}):(\d{2}):(\d{2})$/.exec(time)
  if (!match) throw new Error(`Format waktu tidak dikenal: ${time}`)
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])
}

function isoDate(yyyymmdd) {
  return `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`
}

function hexColor(raw) {
  return raw.startsWith('#') ? raw.toUpperCase() : `#${raw.toUpperCase()}`
}

const routes = readCsv('routes.txt')
const stops = readCsv('stops.txt')
const trips = readCsv('trips.txt')
const stopTimes = readCsv('stop_times.txt')
const calendar = readCsv('calendar.txt')
const calendarDates = readCsv('calendar_dates.txt')

// --- Validasi awal: struktur yang diharapkan ---
for (const required of ['route_id', 'route_short_name', 'route_long_name', 'route_color', 'route_text_color']) {
  if (!(required in routes[0])) throw new Error(`routes.txt tidak memuat kolom ${required}`)
}

// --- Layanan (service_id) ---
const services = {}
const starts = []
const ends = []
const dayKeys = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

for (const row of calendar) {
  services[row.service_id] = {
    weekdays: dayKeys.map((key) => Number(row[key])),
    removedOn: []
  }
  starts.push(row.start_date)
  ends.push(row.end_date)
}

for (const row of calendarDates) {
  const type = Number(row.exception_type)
  if (type !== 2) {
    throw new Error(`exception_type ${type} belum didukung oleh skrip ini (tanggal ${row.date})`)
  }
  if (!services[row.service_id]) {
    throw new Error(`calendar_dates merujuk layanan tak dikenal: ${row.service_id}`)
  }
  services[row.service_id].removedOn.push(isoDate(row.date))
}
for (const service of Object.values(services)) {
  service.removedOn.sort()
}

// --- Stasiun yang benar-benar dipakai ---
const referencedStops = new Set(stopTimes.map((row) => row.stop_id))
const stations = stops
  .filter((stop) => referencedStops.has(stop.stop_id))
  .map((stop) => ({ id: stop.stop_id, name: stop.stop_name.toUpperCase() }))
  .sort((a, b) => a.name.localeCompare(b.name, 'id'))

const lines = routes.map((route) => ({
  id: route.route_id,
  short: route.route_short_name,
  name: route.route_long_name,
  color: hexColor(route.route_color),
  textColor: hexColor(route.route_text_color)
}))

// --- Rangkaian waktu setiap trip ---
const stopsByTrip = new Map()
for (const row of stopTimes) {
  const bucket = stopsByTrip.get(row.trip_id) ?? []
  bucket.push({
    seq: Number(row.stop_sequence),
    stationId: row.stop_id,
    arr: toSeconds(row.arrival_time),
    dep: toSeconds(row.departure_time)
  })
  stopsByTrip.set(row.trip_id, bucket)
}

const lineIds = new Set(lines.map((line) => line.id))
const tripsOut = trips.map((trip) => {
  const times = stopsByTrip.get(trip.trip_id)
  if (!times || times.length < 2) {
    throw new Error(`Trip ${trip.trip_id} tidak memiliki urutan waktu yang lengkap`)
  }
  if (!lineIds.has(trip.route_id)) {
    throw new Error(`Trip ${trip.trip_id} merujuk jalur tak dikenal: ${trip.route_id}`)
  }
  if (!services[trip.service_id]) {
    throw new Error(`Trip ${trip.trip_id} merujuk layanan tak dikenal: ${trip.service_id}`)
  }
  times.sort((a, b) => a.seq - b.seq)

  const seen = new Set()
  let previousDep = -1
  const stopsOut = times.map((time) => {
    if (seen.has(time.stationId)) {
      throw new Error(`Trip ${trip.trip_id} melewati stasiun ${time.stationId} lebih dari sekali`)
    }
    seen.add(time.stationId)
    if (time.arr < previousDep || time.dep < time.arr) {
      // Waktu tiba harus >= keberangkatan stasiun sebelumnya; keberangkatan >= kedatangan.
      throw new Error(`Waktu tidak monoton pada trip ${trip.trip_id} di ${time.stationId}`)
    }
    previousDep = time.dep
    return [time.stationId, time.arr, time.dep]
  })

  return {
    id: trip.trip_id,
    lineId: trip.route_id,
    headsign: trip.trip_headsign,
    serviceId: trip.service_id,
    stops: stopsOut
  }
})

const timetable = {
  meta: {
    version: 1,
    source: 'Open-KRL GTFS v0.1.0',
    sourceUrl: 'https://github.com/open-krl/pipeline/releases/tag/v0.1.0',
    attribution:
      'KRL Commuter Line GTFS data compiled and verified by Open-KRL (https://github.com/open-krl/)',
    license: 'CC-BY-4.0',
    capturedOn: isoDate(starts.sort()[0]),
    validFrom: isoDate(starts[0]),
    validUntil: isoDate(ends.sort()[ends.length - 1]),
    timezone: 'Asia/Jakarta',
    dayType: 'weekday'
  },
  services,
  lines,
  stations,
  trips: tripsOut
}

writeFileSync(outFile, `${JSON.stringify(timetable)}\n`, 'utf8')

const stopTimeCount = tripsOut.reduce((total, trip) => total + trip.stops.length, 0)
console.log(`Ditulis: ${outFile}`)
console.log(
  `Jalur: ${lines.length}, stasiun: ${stations.length}, trip: ${tripsOut.length}, waktu berhenti: ${stopTimeCount}`
)
console.log(
  `Masa berlaku: ${timetable.meta.validFrom} s.d. ${timetable.meta.validUntil} (${Object.keys(services).length} layanan)`
)
