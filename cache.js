import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { fetchHotels, fetchOffers } from './provider.js'

const cacheDir = process.env.IHG_CACHE_DIR || '.cache'
mkdirSync(cacheDir, { recursive: true })

export const maxAge = 2 * 3600000
const staleAge = 7 * 86400000
const directoryAge = 12 * 3600000
const maxConcurrent = Math.min(
  6,
  Math.max(1, Number(process.env.IHG_CONCURRENCY) || 4),
)
const maxPending = 48
const queue = []
const pending = new Map()
const directoryPending = new Map()
let active = 0

const pathFor = (city, date, cash) =>
  join(cacheDir, (cash ? 'cash' : 'city') + '-' + city + '-' + date + '.json')
const directoryPath = (city) => join(cacheDir, 'hotels-' + city + '.json')
const directorySchemaVersion = 2

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return null
  }
}

function writeJson(path, value) {
  const temp =
    path +
    '.' +
    process.pid +
    '-' +
    Math.random().toString(36).slice(2) +
    '.tmp'
  writeFileSync(temp, JSON.stringify(value))
  renameSync(temp, path)
}

function fresh(entry, history = false) {
  if (!entry || !Array.isArray(entry.rows)) return null
  const age = Date.now() - entry.at
  if (age < maxAge) return entry
  return history && age < staleAge ? { ...entry, stale: true } : null
}

export function cached(city, date, cash = false, history = false) {
  const cityEntry = fresh(readJson(pathFor(city, date, false)), history)
  if (!cash) return cityEntry
  const cashEntry = fresh(readJson(pathFor(city, date, true)), history)
  if (cashEntry) return cashEntry
  if (cityEntry && Array.isArray(cityEntry.cashRows)) {
    return {
      rows: cityEntry.cashRows,
      count: cityEntry.cashCount ?? cityEntry.count,
      at: cityEntry.at,
      ...(cityEntry.stale ? { stale: true } : {}),
    }
  }
  return null
}

function formatEntry(entry, cash) {
  if (cash) {
    return {
      rows: Array.isArray(entry.cashRows) ? entry.cashRows : entry.rows || [],
      count: entry.cashCount ?? entry.count,
      at: entry.at,
      ...(entry.stale ? { stale: true } : {}),
    }
  }
  return {
    rows: entry.rows,
    count: entry.count,
    at: entry.at,
    ...(Array.isArray(entry.cashRows)
      ? { cashRows: entry.cashRows, cashCount: entry.cashCount ?? entry.count }
      : {}),
    ...(entry.stale ? { stale: true } : {}),
  }
}

function saveEntry(city, date, entry) {
  writeJson(pathFor(city, date, false), {
    rows: entry.rows,
    count: entry.count,
    cashRows: entry.cashRows,
    cashCount: entry.cashCount ?? entry.count,
    at: entry.at,
  })
  writeJson(pathFor(city, date, true), {
    rows: entry.cashRows || [],
    count: entry.cashCount ?? entry.count,
    at: entry.at,
  })
}

function pump() {
  while (active < maxConcurrent && queue.length) {
    const job = queue.shift()
    active++
    job.run().finally(() => {
      active--
      pump()
    })
  }
}

function schedule(job, priority) {
  if (priority) {
    const firstLow = queue.findIndex((item) => !item.priority)
    if (firstLow < 0) queue.push(job)
    else queue.splice(firstLow, 0, job)
  } else queue.push(job)
  pump()
}

function directory(city, date) {
  const path = directoryPath(city)
  const saved = readJson(path)
  if (
    saved &&
    saved.coordinateVersion === directorySchemaVersion &&
    Array.isArray(saved.hotels) &&
    saved.hotels.length &&
    Date.now() - saved.at < directoryAge
  )
    return Promise.resolve(saved.hotels)
  if (directoryPending.has(city)) return directoryPending.get(city)
  const task = fetchHotels(city, date)
    .then((hotels) => {
      writeJson(path, {
        at: Date.now(),
        hotels,
        coordinateVersion: directorySchemaVersion,
      })
      return hotels
    })
    .catch((error) => {
      if (saved?.hotels?.length) return saved.hotels
      throw error
    })
    .finally(() => directoryPending.delete(city))
  directoryPending.set(city, task)
  return task
}

export async function lookupHotel(city, date, code) {
  const hotels = await directory(city, date)
  return hotels.find((hotel) => hotel.id === code) || null
}

function fetchEntry(city, date) {
  return directory(city, date).then(async (hotels) => {
    const quotes = await fetchOffers(city, date, hotels)
    const entry = { ...quotes, at: Date.now() }
    saveEntry(city, date, entry)
    return entry
  })
}

export function lookup(
  city,
  date,
  cash = false,
  refresh = false,
  priority = true,
) {
  const value = cached(city, date, cash)
  if (value && (!refresh || Date.now() - value.at < 30000))
    return Promise.resolve(formatEntry(value, cash))
  const key = city + '\0' + date
  let task = pending.get(key)
  if (!task) {
    if (pending.size >= maxPending)
      return Promise.reject(Error('正在查询其他日期，请稍后再试'))
    task = new Promise((resolve, reject) => {
      schedule(
        {
          priority,
          run: async () => {
            try {
              resolve(await fetchEntry(city, date))
            } catch (error) {
              reject(error)
            }
          },
        },
        priority,
      )
    })
    pending.set(key, task)
    const clear = () => pending.delete(key)
    task.then(clear, clear)
  }
  return task.then((entry) => formatEntry(entry, cash))
}
