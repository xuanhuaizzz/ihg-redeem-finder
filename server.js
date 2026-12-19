import QRCode from 'qrcode'
import { createServer } from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { resolve, extname } from 'node:path'
import { networkInterfaces } from 'node:os'
import { cities, today, datesOf, addDays } from './src/shared.js'
import { lookup, cached } from './cache.js'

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
