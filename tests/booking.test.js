import test from 'node:test'
import assert from 'node:assert/strict'
import {
  datesOf,
  bookingUrl,
  addDays,
  weekday,
  cities,
  chinaSpecialDays,
  lunarDate,
} from '../src/shared.js'
import { parseCard, parseHotelIntro, parseOffers } from '../provider.js'
const card = { id: 'SYXHA', title: 'InterContinental 三亚半山半岛洲际度假酒店' }
test('跨年一晚的积分兑换链接保留入住信息', () => {
  const url = new URL(bookingUrl('三亚', '2026-12-31', 'SYXHA'))
  const q = url.searchParams
  assert.equal(url.hostname, 'www.ihg.com.cn')
  assert.equal(q.get('qSlH'), 'SYXHA')
  assert.equal(q.get('qCiMy'), '112026')
  assert.equal(q.get('qCoD'), '01')
  assert.equal(q.get('qCoMy'), '002027')
  assert.equal(q.get('qPt'), 'POINTS')
  assert.equal(q.get('qAdlt'), '2')
})
test('现金查询不带积分筛选', () => {
  const q = new URL(bookingUrl('上海', '2027-01-10', '', true)).searchParams
  assert.equal(q.has('qPt'), false)
  assert.equal(q.get('qLat'), String(cities['上海'][0]))
})
test('福州已加入目的地及亲子榜单配置', async () => {
  assert.deepEqual(cities['福州'], [26.0745, 119.2965])
  const { familyCityView, familyHotelsData } = await import(
    '../src/family-hotels.js'
  )
  assert.equal(familyHotelsData.cityTargets['福州'], 4)
  const view = familyCityView('福州')
  assert.equal(view.status, 'partial')
  assert.equal(view.target, 4)
  assert.equal(view.hotels.length, 3)
  assert.deepEqual(
    view.hotels.map((hotel) => [hotel.id, hotel.name]),
    [
      ['FOCEC', '福州榕发会展假日酒店'],
      ['FOCHA', '福州世茂洲际酒店'],
      ['FOCCP', '福州融侨皇冠假日酒店'],
    ],
  )
  assert.equal(view.hotels[0].noteCount, 2)
})
test('日期采用周一开头，包含闰日', () => {
  assert.equal(datesOf('2028-02').length, 29)
  assert.equal(addDays('2028-02-29', 1), '2028-03-01')
  assert.equal(weekday('2027-01-10'), 6)
})
test('解析 IHG 官网酒店介绍与设施', () => {
  const intro = parseHotelIntro({
    marketing: {
      marketingText: {
        welcomeMessage: '<p>第一段介绍</p><p>第二段 &amp; 更多</p>',
      },
    },
    brandInfo: { SPBrandName: '洲际', brandName: 'InterContinental' },
    address: { street1: '测试路 88 号', city: '上海', country: { name: '中国' } },
    callCenter: { phoneNumber: '400-000-0000' },
    facilities: [{ name: '儿童乐园' }, { name: '室内泳池' }, { name: '儿童乐园' }],
    profile: { averageReview: 4.6, totalReviews: 321, dateOpened: '2010-01-01' },
    policies: { pet: { petsAllowed: false, description: '<p>不允许携带宠物</p>' } },
    parking: {
      carParkingAvailable: true,
      complimentaryDailySelfParking: true,
      parkingDescription: '<p>提供免费停车场</p>',
    },
  })
  assert.equal(intro.description, '第一段介绍\n\n第二段 & 更多')
  assert.equal(intro.brand, '洲际')
  assert.equal(intro.address, '测试路 88 号 上海 中国')
  assert.equal(intro.phone, '400-000-0000')
  assert.deepEqual(intro.facilities, ['儿童乐园', '室内泳池'])
  assert.equal(intro.petPolicy.allowed, false)
  assert.equal(intro.petPolicy.description, '不允许携带宠物')
  assert.equal(intro.parking.complimentary, true)
  assert.equal(intro.parking.description, '提供免费停车场')
})
test('提取折扣后的积分报价', () => {
  const data = parseCard({
    ...card,
    price: '22,000\n18,700\n积分 / 天数\n积分 每 天数\n选择酒店',
  })
  assert.equal(data.points, 18700)
  assert.equal(data.name, '三亚半山半岛洲际度假酒店')
})
test('现金、未知与无房状态分开处理', () => {
  const raw = { ...card, price: '1,401\nCNY / 天数\n选择酒店' }
  assert.equal(parseCard(raw).status, 'unknown')
  assert.equal(parseCard({ ...raw, unavailable: true }).status, 'unavailable')
  assert.equal(parseCard({ ...raw, unavailable: true }).points, null)
  assert.equal(parseCard(raw, true).cash, 1401)
  assert.equal(
    parseCard({ ...raw, price: '18,700\n积分 / 天数' }, true),
    undefined,
  )
})
test('官网批量报价同时生成积分、无房和含税现金价', () => {
  const hotels = [
    { id: 'AAAAB', name: '甲酒店' },
    { id: 'CCCCC', name: '乙酒店' },
    { id: 'DDDDD', name: '丙酒店' },
    { id: 'EEEEE', name: '丁酒店' },
  ]
  const quotes = parseOffers(hotels, {
    hotels: [
      {
        hotelMnemonic: 'AAAAB',
        availabilityStatus: 'OPEN',
        lowestPointsOnlyCost: { points: 18700 },
        lowestCashOnlyCost: {
          baseAmount: '1200.00',
          amountAfterTax: '1401.23',
        },
        propertyCurrency: 'CNY',
      },
      {
        hotelMnemonic: 'CCCCC',
        availabilityStatus: 'OPEN',
        lowestCashOnlyCost: {
          baseAmount: '800.00',
          amountAfterTax: '901.40',
        },
        propertyCurrency: 'CNY',
      },
      { hotelMnemonic: 'DDDDD', availabilityStatus: 'CLOSED' },
    ],
  })
  assert.deepEqual(quotes.rows, [
    { id: 'AAAAB', name: '甲酒店', points: 18700, status: 'available' },
    { id: 'CCCCC', name: '乙酒店', points: null, status: 'unavailable' },
    { id: 'DDDDD', name: '丙酒店', points: null, status: 'unavailable' },
    { id: 'EEEEE', name: '丁酒店', points: null, status: 'unknown' },
  ])
  assert.equal(quotes.count, 4)
  assert.deepEqual(quotes.cashRows, [
    { id: 'AAAAB', name: '甲酒店', cash: 1401, currency: 'CNY' },
    { id: 'CCCCC', name: '乙酒店', cash: 901, currency: 'CNY' },
  ])
  assert.equal(quotes.cashCount, 4)
})
test('官网酒店目录坐标会保留到积分报价行', () => {
  const quotes = parseOffers(
    [{ id: 'AAAAB', name: '甲酒店', latitude: 31.23, longitude: 121.47 }],
    {
      hotels: [
        {
          hotelMnemonic: 'AAAAB',
          lowestPointsOnlyCost: { points: 20000 },
        },
      ],
    },
  )
  assert.deepEqual(quotes.rows[0], {
    id: 'AAAAB',
    name: '甲酒店',
    points: 20000,
    status: 'available',
    latitude: 31.23,
    longitude: 121.47,
  })
})
test('2027 年节假日与调休上班日按官方通知标记', () => {
  assert.deepEqual(chinaSpecialDays['2027-01-01'], {
    type: 'holiday',
    tag: '休',
    name: '元旦',
    label: '元旦假期',
  })
  assert.equal(chinaSpecialDays['2027-02-05'].label, '春节假期')
  assert.equal(chinaSpecialDays['2027-02-13'].label, '春节假期')
  assert.equal(chinaSpecialDays['2027-02-04'], undefined)
  assert.deepEqual(chinaSpecialDays['2027-02-14'], {
    type: 'workday',
    tag: '班',
    name: '春节调休上班',
    label: '春节调休上班',
  })
  assert.equal(chinaSpecialDays['2027-04-05'].tag, '休')
  assert.equal(chinaSpecialDays['2027-05-05'].tag, '休')
  assert.equal(chinaSpecialDays['2027-05-08'].tag, '班')
  assert.equal(chinaSpecialDays['2027-06-09'].tag, '休')
  assert.equal(chinaSpecialDays['2027-09-15'].tag, '休')
  assert.equal(chinaSpecialDays['2027-10-07'].tag, '休')
  assert.equal(chinaSpecialDays['2027-09-26'].tag, '班')
  assert.equal(chinaSpecialDays['2027-10-09'].tag, '班')
  const values = Object.values(chinaSpecialDays)
  assert.equal(values.filter((day) => day.type === 'holiday').length, 29)
  assert.equal(values.filter((day) => day.type === 'workday').length, 5)
})
test('日期显示农历月日，尤其是春节初一初二', () => {
  assert.equal(lunarDate('2026-12-23').text, '冬月十五')
  assert.equal(lunarDate('2027-02-07').text, '正月初一')
  assert.equal(lunarDate('2027-02-08').text, '正月初二')
  assert.equal(lunarDate('2027-06-09').text, '五月初五')
  assert.equal(lunarDate('2027-09-15').text, '八月十五')
})
