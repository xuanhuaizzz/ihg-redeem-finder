import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { addDays, shiftMonth, today } from '../src/shared.js'

test('跨月、暂停再继续、收藏和比价，手机与桌面保持同样的查询条件', async (t) => {
  const port = String(21000 + (process.pid % 10000))
  const server = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: port },
  })
  t.after(() => server.kill())
  await once(server.stdout, 'data')
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const month = shiftMonth(today().slice(0, 7), 2)
  const rangeDate = addDays(today(), 1)
  for (const width of [390, 1280]) {
    const p = await browser.newPage({
      viewport: { width, height: 843 },
      locale: 'zh-CN',
    })
    p.setDefaultTimeout(4500)
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    const queried = []
    await p.route('**/api/**', async (route) => {
      const url = new URL(route.request().url())
      const date = url.searchParams.get('date')
      const cash = url.searchParams.get('cash') === '1'
      const city = url.searchParams.get('city')
      const sh = city === '上海'
      const rows = sh
        ? [
            { id: 'SHASD', name: '上海浦东丽晶酒店' },
            { id: 'SYXHA', name: '三亚半山半岛洲际度假酒店' },
          ]
        : [
            { id: 'SYXOA', name: '三亚湾假日度假酒店' },
            { id: 'SYXHA', name: '三亚半山半岛洲际度假酒店' },
          ]
      if (url.pathname === '/api/month') return route.fulfill({ json: {} })
      if (!cash) queried.push(date)
      await new Promise((resolve) => setTimeout(resolve, 160))
      if (cash) {
        const row = sh ? rows[0] : rows.find((hotel) => hotel.id === 'SYXHA')
        return route.fulfill({
          json: {
            rows: [{ ...row, cash: 1200, currency: 'CNY' }],
            count: rows.length,
            at: Date.now(),
          },
        })
      }
      await route.fulfill({
        json: {
          rows: rows.map((row) => ({
            ...row,
            latitude:
              (sh ? 31.23 : 18.25) + (row.id === 'SYXHA' ? 0.02 : -0.03),
            longitude:
              (sh ? 121.47 : 109.51) + (row.id === 'SYXHA' ? 0.02 : 0.04),
            points:
              date === rangeDate && row.id === 'SYXHA'
                ? null
                : sh
              ? row.id === 'SHASD'
                ? 30000
                : 40000
              : row.id === 'SYXHA'
                ? 20000
                : 25000,
            status:
              date === rangeDate && row.id === 'SYXHA'
                ? 'unavailable'
                : 'available',
          })),
          count: rows.length,
          at: Date.now(),
        },
      })
    })
    const click = (name) =>
      p.getByRole('button', { name, exact: true }).first().click()
    await p.goto('http://127.0.0.1:' + port)
    await p.locator('.mapSection').waitFor()
    await p.locator('.mapTile').first().waitFor()
    assert.match(
      await p.locator('.mapTile').first().getAttribute('src'),
      /^\/tiles\/\d+\/\d+\/\d+\.png$/,
    )
    await p.waitForFunction(() => {
      const image = document.querySelector('.mapTile')
      return image?.complete && image.naturalWidth > 0
    })
    assert.equal(
      await p.locator('.mapTile').first().evaluate((image) => image.naturalWidth > 0),
      true,
    )
    await p.getByRole('button', { name: '放大地图' }).click()
    await p.getByRole('button', { name: '缩小地图' }).click()
    await click('亲子酒店')
    await p.locator('.familyBoard').waitFor()
    assert.match(
      await p.locator('.familyBoard').innerText(),
      /三亚亲子酒店/,
    )
    assert.ok((await p.locator('.familyHotel').count()) >= 1)
    assert.ok(
      (
        await p.locator('.familyHotel a').evaluateAll((links) =>
          links.map((link) => link.getAttribute('href')),
        )
      ).some((href) => href.startsWith('https://www.xiaohongshu.com/explore/')),
    )
    assert.equal(await p.locator('.tagFilter,.hotelTags').count(), 0)
    await click('地图选酒店')
    await p.locator('.mapHotelList').waitFor()
    await p
      .locator('.mapHotelList > div > button')
      .filter({ hasText: 'SYXHA' })
      .click()
    await p.getByRole('button', { name: '时间段', exact: true }).click()
    await p.getByLabel('地图开始日期').fill(today())
    await p.getByLabel('地图结束日期').fill(addDays(today(), 1))
    await p.getByRole('button', { name: '查询时间段价格', exact: true }).click()
    await p.getByText('时间段平均积分', { exact: true }).waitFor()
    await p.getByText('均值 25,000', { exact: true }).first().waitFor()
    assert.match(
      await p
        .locator('.mapHotelList > div > button')
        .filter({ hasText: 'SYXHA' })
        .innerText(),
      /—/,
    )
    await p.getByRole('button', { name: '单日', exact: true }).click()
    await p.getByRole('button', { name: /查看 三亚半山半岛洲际度假酒店.*按月积分/ }).click()
    await p.getByText(/≈ ¥600/).waitFor()
    assert.equal(await p.locator('.stay .hotelTags').count(), 0)
    await click('收藏酒店')
    await p.locator('.hotel .pick').click()
    const allHotels = await p.locator('.options > button').count()
    assert.ok(allHotels >= 2)
    assert.equal(await p.locator('.hotel .tagFilter').count(), 0)
    const favoriteOption = await p
      .locator('.options > button')
      .first()
      .innerText()
    assert.match(favoriteOption, /★ 已收藏/)
    assert.match(favoriteOption, /SYXHA/)
    assert.match(await p.locator('.options > button').last().innerText(), /SYXOA/)
    await p.locator('.options > button').first().click()
    await click('下个月')
    await p.locator('.day.normal,.day.best').first().waitFor()
    await p.locator('.legend').getByText('节假日').waitFor()
    await p.locator('.legend').getByText('调休上班').waitFor()
    if (month === '2027-02') {
      assert.equal(await p.locator('.day.holiday .specialPill').count(), 9)
      assert.equal(await p.locator('.day.workday .specialPill').count(), 1)
      const holiday = await p
        .getByRole('button', { name: /2月5日.*春节假期/ })
        .innerText()
      const workday = await p
        .getByRole('button', { name: /2月14日.*春节调休上班/ })
        .innerText()
      assert.match(holiday, /休/)
      assert.match(workday, /班/)
    }
    await click('查询整月')
    await click('暂停查询')
    await p.locator('.search:enabled').waitFor()
    const pausedCount = queried.filter((d) => d.startsWith(month)).length
    assert.ok(pausedCount >= 2 && pausedCount <= 5)
    const doneBefore = Number(
      (await p.locator('.calfoot').innerText()).match(/已查\s*(\d+)/)?.[1],
    )
    await click('继续查询')
    await p.waitForFunction((min) => {
      const text = document.querySelector('.calfoot')?.textContent || ''
      return Number(text.match(/已查\s*(\d+)/)?.[1] || 0) > min
    }, doneBefore)
    await p.locator('.city .pick').click()
    await click('上海')
    await p.getByText(/≈ ¥400/).waitFor()
    assert.equal(await p.locator('.stay .hotelTags').count(), 0)
    await p.locator('.hotel .pick').click()
    const shanghaiFirst = await p
      .locator('.options > button')
      .first()
      .innerText()
    assert.match(shanghaiFirst, /SHASD/)
    assert.doesNotMatch(shanghaiFirst, /已收藏/)
    assert.equal(await p.getByText(/★ 已收藏/).count(), 0)
    await p.locator('.options > button').first().click()
    assert.equal(await p.locator('.day.best').count(), 1)
    await click('同城比价')
    await p.locator('input[type=date]').fill(month + '-14')
    await p.locator('.row .out').first().waitFor()
    assert.equal(await p.locator('.comparison .tagFilter').count(), 0)
    await p.locator('.row:not(.tablehead)').first().waitFor()
    const link = new URL(
      await p.locator('.row .out').first().getAttribute('href'),
    )
    assert.equal(link.searchParams.get('qSlH'), 'SHASD')
    assert.equal(link.searchParams.get('qCiD'), '14')
    await click('我的收藏')
    await p.locator('.saved .out').click()
    await p.getByText(/≈ ¥600/).waitFor()
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      width,
    )
    assert.deepEqual(errors, [])
    await p.close()
  }
})
