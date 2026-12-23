export const cities = {
  三亚: [18.2528, 109.5119],
  上海: [31.2304, 121.4737],
  北京: [39.9042, 116.4074],
  深圳: [22.5431, 114.0579],
  广州: [23.1291, 113.2644],
  杭州: [30.2741, 120.1551],
  成都: [30.5728, 104.0668],
  南京: [32.0603, 118.7969],
  苏州: [31.2989, 120.5853],
  重庆: [29.563, 106.5516],
  厦门: [24.4798, 118.0894],
  福州: [26.0745, 119.2965],
  珠海: [22.271, 113.5767],
  青岛: [36.0671, 120.3826],
  武汉: [30.5928, 114.3055],
  长沙: [28.2282, 112.9388],
  西安: [34.3416, 108.9398],
  昆明: [25.0389, 102.7183],
  大理: [25.6065, 100.2676],
  丽江: [26.8721, 100.2296],
  海口: [20.044, 110.1999],
  天津: [39.0842, 117.2009],
  大连: [38.914, 121.6147],
  宁波: [29.8683, 121.544],
  无锡: [31.4912, 120.3119],
  香港: [22.3193, 114.1694],
  澳门: [22.1987, 113.5439],
  台北: [25.033, 121.5654],
  东京: [35.6762, 139.6503],
  大阪: [34.6937, 135.5023],
  京都: [35.0116, 135.7681],
  首尔: [37.5665, 126.978],
  曼谷: [13.7563, 100.5018],
  普吉岛: [7.8804, 98.3923],
  新加坡: [1.3521, 103.8198],
  巴厘岛: [-8.65, 115.2167],
  吉隆坡: [3.139, 101.6869],
  伦敦: [51.5074, -0.1278],
  巴黎: [48.8566, 2.3522],
  悉尼: [-33.8688, 151.2093],
  纽约: [40.7128, -74.006],
}
export const pad = (x) => String(x).padStart(2, '0')
export const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(
    new Date(),
  )
export const addDays = (s, n) =>
  new Date(Date.parse(s + 'T00:00:00Z') + 86400000 * n)
    .toISOString()
    .slice(0, 10)
// 国务院办公厅关于 2027 年部分节假日安排的通知（2026-11-05）
// https://www.gov.cn/zhengce/zhengceku/202611/content_7085102.htm
const holidayRanges = [
  { name: '元旦', from: '2027-01-01', to: '2027-01-03' },
  { name: '春节', from: '2027-02-05', to: '2027-02-13' },
  { name: '清明节', from: '2027-04-03', to: '2027-04-05' },
  { name: '劳动节', from: '2027-05-01', to: '2027-05-05' },
  { name: '端午节', from: '2027-06-09', to: '2027-06-09' },
  { name: '中秋节', from: '2027-09-15', to: '2027-09-15' },
  { name: '国庆节', from: '2027-10-01', to: '2027-10-07' },
]
const makeupWorkdays = [
  { date: '2027-01-31', name: '春节调休上班' },
  { date: '2027-02-14', name: '春节调休上班' },
  { date: '2027-05-08', name: '劳动节调休上班' },
  { date: '2027-09-26', name: '国庆节调休上班' },
  { date: '2027-10-09', name: '国庆节调休上班' },
]
export const chinaSpecialDays = (() => {
  const days = {}
  for (const { name, from, to } of holidayRanges) {
    for (let date = from; date <= to; date = addDays(date, 1)) {
      days[date] = {
        type: 'holiday',
        tag: '休',
        name,
        label: name + '假期',
      }
    }
  }
  for (const { date, name } of makeupWorkdays) {
    days[date] = { type: 'workday', tag: '班', name, label: name }
  }
  return days
})()
export function shiftMonth(m, n) {
  const d = new Date(m + '-01T00:00:00Z')
  d.setUTCMonth(d.getUTCMonth() + n)
  return d.toISOString().slice(0, 7)
}
export const datesOf = (m) =>
  Array.from(
    { length: +addDays(shiftMonth(m, 1) + '-01', -1).slice(-2) },
    (_, i) => m + '-' + pad(i + 1),
  )
export const weekday = (s) => (new Date(s + 'T00:00:00Z').getUTCDay() + 6) % 7
export const monthTitle = (m) =>
  m.slice(0, 4) + '年' + Number(m.slice(5, 7)) + '月'
export const shortDate = (s) =>
  +s.slice(5, 7) + '月' + Number(s.slice(-2)) + '日'
export const label = (s) => shortDate(s) + ' 周' + '一二三四五六日'[weekday(s)]
export const fmt = (n) => n.toLocaleString('en-US')
const lunarCache = new Map()
const lunarDays = [
  '初一',
  '初二',
  '初三',
  '初四',
  '初五',
  '初六',
  '初七',
  '初八',
  '初九',
  '初十',
  '十一',
  '十二',
  '十三',
  '十四',
  '十五',
  '十六',
  '十七',
  '十八',
  '十九',
  '二十',
  '廿一',
  '廿二',
  '廿三',
  '廿四',
  '廿五',
  '廿六',
  '廿七',
  '廿八',
  '廿九',
  '三十',
]
export function lunarDate(s) {
  if (lunarCache.has(s)) return lunarCache.get(s)
  try {
    const date = new Date(s + 'T12:00:00+08:00')
    const parts = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
      timeZone: 'Asia/Shanghai',
      month: 'long',
      day: 'numeric',
    }).formatToParts(date)
    const rawMonth = parts.find((part) => part.type === 'month')?.value || ''
    const day = Number(
      parts.find((part) => part.type === 'day')?.value || 0,
    )
    if (!rawMonth || !Number.isInteger(day) || day < 1 || day > 30)
      throw Error('未能识别农历')
    const month =
      rawMonth === '十一月'
        ? '冬月'
        : rawMonth === '十二月'
          ? '腊月'
          : rawMonth
    const dayName = lunarDays[day - 1]
    const result = {
      month,
      day,
      dayName,
      text: month + dayName,
    }
    lunarCache.set(s, result)
    return result
  } catch {
    const fallback = {
      month: '',
      day: 0,
      dayName: '',
      text: '',
    }
    lunarCache.set(s, fallback)
    return fallback
  }
}
export function bookingUrl(city, date, code = '', cash = false) {
  const out = addDays(date, 1)
  const my = (s) => pad(Number(s.slice(5, 7)) - 1) + s.slice(0, 4)
  const params = new URLSearchParams({
    qDest: city,
    ...(code
      ? { qSlH: code }
      : {
          qLat: cities[city][0],
          qLng: cities[city][1],
          qRad: 100,
          qRdU: 'km',
        }),
    qCiD: date.slice(-2),
    qCiMy: my(date),
    qCoD: out.slice(-2),
    qCoMy: my(out),
    qRms: 1,
    qAdlt: 2,
    qChld: 0,
    ...(cash ? {} : { qPt: 'POINTS', qRtP: 'IVANI', qAAR: 'IVANI' }),
  })
  return (
    'https://www.ihg.com.cn/hotels/cn/zh/find-hotels/' +
    (code ? 'select-roomrate' : 'hotel-search') +
    '?' +
    params
  )
}
