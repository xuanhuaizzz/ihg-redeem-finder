import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { addDays, today } from '../src/shared.js'

test('一次报价请求同时填充积分与现金缓存，后续请求直接复用', async (t) => {
  let hotelCalls = 0,
    offerCalls = 0
  const upstream = createServer(async (req, res) => {
    for await (const _ of req);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
    if (req.url.startsWith('/graphql/v1/hotels')) {
      hotelCalls++
      return res.end(
        JSON.stringify({
          data: {
            getHotels: {
              hotelInfo: [
                {
                  hotelCode: 'SYXHA',
                  callCenter: { phoneNumber: '400-000-0000' },
                  address: {
                    street1: '测试地址 88 号',
                    city: '三亚',
                    country: { name: '中国' },
                  },
                  marketing: {
                    marketingText: {
                      welcomeMessage: '<p>IHG 官网酒店介绍</p>',
                    },
                  },
                  brandInfo: { SPBrandName: '洲际' },
                  facilities: [{ name: '儿童乐园' }, { name: '室内泳池' }],
                  profile: {
                    name: '三亚半山半岛洲际度假酒店',
                    averageReview: 4.7,
                    totalReviews: 100,
                  },
                },
                {
                  hotelCode: 'LQSHX',
                  profile: { name: '海南清水湾金普顿酒店' },
                },
              ],
            },
          },
        }),
      )
    }
    if (req.url.startsWith('/availability/v3/hotels/offers')) {
      offerCalls++
      return res.end(
        JSON.stringify({
          hotels: [
            {
              hotelMnemonic: 'SYXHA',
              availabilityStatus: 'OPEN',
              lowestPointsOnlyCost: { points: 51000 },
              lowestCashOnlyCost: { amountAfterTax: '1771.22' },
              propertyCurrency: 'CNY',
            },
            {
              hotelMnemonic: 'LQSHX',
              availabilityStatus: 'OPEN',
              lowestCashOnlyCost: { amountAfterTax: '899.45' },
              propertyCurrency: 'CNY',
            },
          ],
        }),
      )
    }
    res.writeHead(404).end()
  })
  await new Promise((resolve) => upstream.listen(0, '127.0.0.1', resolve))
  t.after(() => upstream.close())

  const cacheDir = mkdtempSync(join(tmpdir(), 'ihg-cache-'))
  t.after(() => rmSync(cacheDir, { recursive: true, force: true }))
  const port = String(23000 + (process.pid % 8000))
  const server = spawn(process.execPath, ['server.js'], {
    env: {
      ...process.env,
      PORT: port,
      IHG_CACHE_DIR: cacheDir,
      IHG_API_ORIGIN: 'http://127.0.0.1:' + upstream.address().port,
      IHG_API_KEY: 'test-key',
    },
  })
  t.after(() => server.kill())
  await once(server.stdout, 'data')

  const date = addDays(today(), 30)
  const day = (cash = false) =>
    fetch(
      `http://127.0.0.1:${port}/api/day?city=${encodeURIComponent('三亚')}&date=${date}&cash=${+cash}`,
      { headers: { 'X-Local-Search': '1' } },
    ).then((response) => response.json())
  const [points, cash] = await Promise.all([day(), day(true)])
  assert.equal(hotelCalls, 1)
  assert.equal(offerCalls, 1)
  assert.deepEqual(points.rows, [
    {
      id: 'SYXHA',
      name: '三亚半山半岛洲际度假酒店',
      points: 51000,
      status: 'available',
    },
    {
      id: 'LQSHX',
      name: '海南清水湾金普顿酒店',
      points: null,
      status: 'unavailable',
    },
  ])
  assert.equal(points.cashRows.length, 2)
  assert.equal(points.cashCount, 2)
  assert.deepEqual(cash.rows, [
    {
      id: 'SYXHA',
      name: '三亚半山半岛洲际度假酒店',
      cash: 1771,
      currency: 'CNY',
    },
    {
      id: 'LQSHX',
      name: '海南清水湾金普顿酒店',
      cash: 899,
      currency: 'CNY',
    },
  ])
  assert.equal(cash.count, 2)

  const cachedCash = await day(true)
  assert.deepEqual(cachedCash.rows, cash.rows)
  assert.equal(hotelCalls, 1)
  assert.equal(offerCalls, 1)

  const month = await fetch(
    `http://127.0.0.1:${port}/api/month?city=${encodeURIComponent('三亚')}&date=${date}`,
    { headers: { 'X-Local-Search': '1' } },
  ).then((response) => response.json())
  assert.equal(month[date].rows[0].points, 51000)

  const hotel = await fetch(
    `http://127.0.0.1:${port}/api/hotel?city=${encodeURIComponent('三亚')}&date=${date}&code=SYXHA`,
    { headers: { 'X-Local-Search': '1' } },
  ).then((response) => response.json())
  assert.equal(hotel.name, '三亚半山半岛洲际度假酒店')
  assert.equal(hotel.introduction.description, 'IHG 官网酒店介绍')
  assert.equal(hotel.introduction.brand, '洲际')
  assert.deepEqual(hotel.introduction.facilities, ['儿童乐园', '室内泳池'])
  assert.equal(hotel.introduction.averageReview, 4.7)
  assert.equal(hotel.introduction.reviewCount, 100)
})
