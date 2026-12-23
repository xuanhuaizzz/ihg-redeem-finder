import QRCode from 'qrcode'
import { createServer } from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { resolve, extname } from 'node:path'
import { networkInterfaces } from 'node:os'
import { cities, today, datesOf, addDays } from './src/shared.js'
import { lookup, lookupHotel, cached } from './cache.js'

const root = resolve('dist')
const port = Number(process.env.PORT || 4173)
const lan = process.argv.includes('--lan')
const privateIp = /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/
const ipList = Object.values(networkInterfaces())
  .flat()
  .filter(
    (i) => i.family === 'IPv4' && !i.internal && privateIp.test(i.address),
  )
  .map((i) => i.address)
const hosts = ['localhost', '127.0.0.1', ...(lan ? ipList : [])]
const content = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
}
const tileFallback = (z, x, y) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><rect width="256" height="256" fill="#edf3f1"/><path d="M0 64h256M0 128h256M0 192h256M64 0v256M128 0v256M192 0v256" stroke="#dfe9e6" stroke-width="1"/><path d="M-20 212C42 178 68 191 103 151s68-55 173-68" fill="none" stroke="#c8d9d4" stroke-width="5" stroke-linecap="round"/><path d="M-12 33C48 81 74 80 120 52s77-37 151 7" fill="none" stroke="#d6e4e0" stroke-width="3" stroke-linecap="round"/><text x="128" y="137" fill="#94aaa6" font-family="sans-serif" font-size="11" text-anchor="middle">底图暂不可用</text><text x="128" y="153" fill="#a4b6b2" font-family="sans-serif" font-size="9" text-anchor="middle">{z}/{x}/{y}</text></svg>`
const server = createServer(async (req, res) => {
  const send = (data, status = 200) => {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    })
    res.end(JSON.stringify(data))
  }
  if (
    req.socket.remoteAddress !== '127.0.0.1' &&
    !(lan && privateIp.test(req.socket.remoteAddress))
  )
    return send({}, 403)
  if (req.method !== 'GET' || !hosts.includes(req.headers.host?.split(':')[0]))
    return send({}, 403)
  try {
    const { pathname, searchParams: q } = new URL(req.url, 'http://localhost')
    if (pathname.startsWith('/api/')) {
      if (
        req.headers['x-local-search'] !== '1' ||
        req.headers['sec-fetch-site'] === 'cross-site'
      )
        return send({}, 403)
      if (pathname === '/api/phone') {
        if (!lan || !ipList.length || req.socket.remoteAddress !== '127.0.0.1')
          return send([])
        const result = await Promise.all(
          ipList.map(async (ip) => {
            const base = 'http://' + ip + ':' + port + '/'
            const url = new URL(base)
            for (const key of ['city', 'date', 'hotel', 'mode']) {
              if (q.has(key)) url.searchParams.set(key, q.get(key).slice(0, 32))
            }
            return {
              base,
              qr: await QRCode.toDataURL(url.href, { width: 240, margin: 3 }),
            }
          }),
        )
        return send(result)
      }
      const city = q.get('city'),
        date = q.get('date')
      if (
        !Object.hasOwn(cities, city) ||
        !/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(date) ||
        date < today() ||
        date > addDays(today(), 349) ||
        !datesOf(date.slice(0, 7)).includes(date)
      )
        return send({ error: '请检查城市和日期' }, 400)
      if (pathname === '/api/hotel') {
        const code = String(q.get('code') || '').toUpperCase()
        if (!/^[A-Z0-9]{5}$/.test(code))
          return send({ error: '请检查酒店代码' }, 400)
        const hotel = await lookupHotel(city, date, code)
        return hotel
          ? send(hotel)
          : send({ error: '官网酒店目录中未找到该酒店' }, 404)
      }
      if (pathname === '/api/month') {
        const entries = {}
        for (const d of datesOf(date.slice(0, 7))) {
          if (d < today()) continue
          const offer = cached(city, d, false, true)
          if (offer) entries[d] = offer
        }
        return send(entries)
      }
      if (pathname === '/api/day')
        return send(
          await lookup(
            city,
            date,
            q.get('cash') === '1',
            q.get('refresh') === '1',
            q.get('scan') !== '1',
          ),
        )
      return send({}, 404)
    }
    const tileMatch = pathname.match(/^\/tiles\/(\d+)\/(\d+)\/(\d+)\.png$/)
    if (tileMatch) {
      const z = Number(tileMatch[1])
      const tileCount = 2 ** z
      const x = Number(tileMatch[2])
      const y = Number(tileMatch[3])
      if (z > 19 || x >= tileCount || y >= tileCount) return send({}, 404)
      try {
        const upstream = await fetch(
          `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
          {
            headers: {
              Accept: 'image/png',
              'User-Agent': 'ihg-redeem-finder/0.1 (local personal app)',
            },
            signal: AbortSignal.timeout(12000),
          },
        )
        if (!upstream.ok) throw new Error(`tile ${upstream.status}`)
        res.writeHead(200, {
          'Content-Type': upstream.headers.get('content-type') || 'image/png',
          'Cache-Control': 'public, max-age=86400',
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'no-referrer',
        })
        return res.end(Buffer.from(await upstream.arrayBuffer()))
      } catch {
        res.writeHead(200, {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Cache-Control': 'public, max-age=300',
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'no-referrer',
        })
        return res.end(tileFallback(z, x, y))
      }
    }
    const path = resolve(
      root,
      '.' + (pathname === '/' ? '/index.html' : pathname),
    )
    if (
      !path.startsWith(root + '/') ||
      !existsSync(path) ||
      !statSync(path).isFile()
    )
      return send({}, 404)
    res.writeHead(200, {
      'Content-Type': content[extname(path)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy':
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    })
    createReadStream(path).pipe(res)
  } catch (e) {
    console.error(e.message.slice(0, 180))
    send({ error: '未能读取 IHG 官网报价，请稍后重试或去官网核实。' }, 502)
  }
})
server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  console.log('http://127.0.0.1:' + port)
  if (lan) for (const ip of ipList) console.log('http://' + ip + ':' + port)
})
for (const event of ['SIGINT', 'SIGTERM'])
  process.on(event, () => {
    server.close()
    process.exit()
  })
