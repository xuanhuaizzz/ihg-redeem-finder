import { familyHotelsData } from './family-hotels-data.js'

export { familyHotelsData }

const STATUS_TEXT = {
  complete: '已达到本城目标数量',
  partial: '已找到部分酒店，未用泛合集或猜测补齐',
  insufficient: '已检索，但暂无满足证据门槛的具体酒店',
  pending: '尚未完成小红书核验',
}

export function familyCityView(city) {
  const target = familyHotelsData.cityTargets[city] || 3
  const saved = familyHotelsData.cities[city]
  if (!saved) {
    return {
      city,
      target,
      status: 'pending',
      statusText: STATUS_TEXT.pending,
      updatedAt: familyHotelsData.updatedAt,
      hotels: [],
      attempts: [],
      opened: 0,
    }
  }
  return {
    ...saved,
    target: saved.target || target,
    statusText: STATUS_TEXT[saved.status] || STATUS_TEXT.pending,
    updatedAt: familyHotelsData.updatedAt,
    hotels: Array.isArray(saved.hotels) ? saved.hotels : [],
  }
}

export function familyHotelEntry(city, hotelId) {
  return familyCityView(city).hotels.find((hotel) => hotel.id === hotelId)
}

export function familySearchUrl(city) {
  return (
    'https://www.xiaohongshu.com/search_result?keyword=' +
    encodeURIComponent(`${city} 洲际旗下 亲子酒店`) +
    '&type=51'
  )
}
