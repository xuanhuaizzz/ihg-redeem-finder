import { cities, addDays, bookingUrl, today } from './src/shared.js'

const apiOrigin = (
  process.env.IHG_API_ORIGIN || 'https://apis.ihg.com.cn'
).replace(/\/$/, '')
const userAgent =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/160.0.0.0 Safari/537.36'
const headers = {
  'content-type': 'application/json; charset=UTF-8',
  accept: 'application/json, text/plain, */*',
  'accept-language': 'zh-CN',
  'ihg-language': 'zh-CN',
  origin: 'https://www.ihg.com.cn',
  referer: 'https://www.ihg.com.cn/',
  'user-agent': userAgent,
}
const hotelQuery = `
query GetHotelDetails($detailsInput: HotelArgs) {
  getHotels(input: $detailsInput) {
    hotelInfo {
      hotelCode
      callCenter {
        phoneNumber
      }
      address {
        street1
        street2
        street3
        city
        zip
        state {
          name
        }
        country {
          name
          code
        }
      }
      marketing {
        marketingText {
          welcomeMessage
        }
      }
      brandInfo {
        SPBrandName
        brandName
        brandCode
        chainCode
      }
      facilities {
        name
        id
      }
      parking {
        complimentaryDailySelfParking
        parkingDescription
        carParkingAvailable
        valetParkingAvailable
      }
      policies {
        pet {
          petsAllowed
          guideDogsOrServiceAnimalsAllowed
          description
        }
      }
      badges {
        name
        id
      }
      profile {
        name
        averageReview
        totalReviews
        dateOpened
        hotelStatus
        latLong {
          lat
          lon
        }
      }
    }
  }
}
`
let apiKeyTask

async function discoverApiKey() {
  const pageUrl = bookingUrl('三亚', today())
  const pageResponse = await fetch(pageUrl, {
    headers: { 'user-agent': userAgent },
    signal: AbortSignal.timeout(8000),
  })
  if (!pageResponse.ok) throw Error('官网页面未能打开')
  const html = await pageResponse.text()
  const scripts = [...html.matchAll(/<script[^>]+src=["']([^"']+)["']/g)].map(
    (match) => new URL(match[1], pageResponse.url).href,
  )
  const mainScript =
    scripts.find((url) => /\/find-hotels\/[^/]+\/main\.js(?:\?|$)/.test(url)) ||
    scripts.find((url) => /\/main\.js(?:\?|$)/.test(url))
  if (!mainScript) throw Error('官网页面未提供查询脚本')
  const scriptResponse = await fetch(mainScript, {
    headers: { 'user-agent': userAgent },
    signal: AbortSignal.timeout(10000),
  })
  if (!scriptResponse.ok) throw Error('官网查询脚本未能读取')
  const source = await scriptResponse.text()
  const match = source.match(
    /chinaRegion\?\{apiKey:[`'"]([A-Za-z0-9+/=_-]{16,})[`'"],url:[`'"]https:\/\/apis\.ihg\.com\.cn\/graphql\/v1\/hotels[`'"]\}/,
  )
  if (!match) throw Error('未能读取官网公开接口配置')
  return match[1]
}

function getApiKey() {
  if (process.env.IHG_API_KEY) return Promise.resolve(process.env.IHG_API_KEY)
  if (!apiKeyTask) {
    apiKeyTask = discoverApiKey().catch((error) => {
      apiKeyTask = null
      throw error
    })
  }
  return apiKeyTask
}

async function postJson(path, body, attempts = 2) {
  let lastError
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const requestHeaders = { ...headers, 'x-ihg-api-key': await getApiKey() }
      const response = await fetch(apiOrigin + path, {
        method: 'POST',
        headers: requestHeaders,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(12000),
      })
      if (response.ok) return await response.json()
      const error = Error('官网接口返回 ' + response.status)
      error.status = response.status
      if (response.status < 500 && response.status !== 429) throw error
      lastError = error
    } catch (error) {
      lastError = error
      if (error.status && error.status < 500 && error.status !== 429)
        throw error
    }
    if (attempt + 1 < attempts)
      await new Promise((resolve) => setTimeout(resolve, 400))
  }
  throw lastError || Error('官网接口暂时不可用')
}

function plainOfficialText(value) {
  return String(value || '')
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*p\s*>/gi, '\n\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

const uniqueText = (values) => [
  ...new Set(
    (Array.isArray(values) ? values : [])
      .map(plainOfficialText)
      .filter(Boolean),
  ),
]

const numberOrNull = (value) => {
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

export function parseHotelIntro(hotel) {
  const address = hotel?.address || {}
  const addressParts = [
    address.street1,
    address.street2,
    address.street3,
    address.city,
    address.state?.name,
    address.country?.name,
    address.zip,
  ]
    .map((part) => String(part || '').trim())
    .filter(Boolean)
  return {
    description: plainOfficialText(
      hotel?.marketing?.marketingText?.welcomeMessage,
    ),
    brand:
      String(
        hotel?.brandInfo?.SPBrandName || hotel?.brandInfo?.brandName || '',
      ).trim(),
    address: [...new Set(addressParts)].join(' '),
    phone: String(hotel?.callCenter?.phoneNumber || '').trim(),
    facilities: uniqueText(
      (hotel?.facilities || []).map((facility) => facility?.name),
    ).slice(0, 18),
    badges: uniqueText((hotel?.badges || []).map((badge) => badge?.name)),
    averageReview: numberOrNull(hotel?.profile?.averageReview),
    reviewCount: numberOrNull(hotel?.profile?.totalReviews),
    openedAt: String(hotel?.profile?.dateOpened || '').trim(),
    status: String(hotel?.profile?.hotelStatus || '').trim(),
    petPolicy: {
      allowed:
        typeof hotel?.policies?.pet?.petsAllowed === 'boolean'
          ? hotel.policies.pet.petsAllowed
          : null,
      description: plainOfficialText(hotel?.policies?.pet?.description),
    },
    parking: {
      available:
        typeof hotel?.parking?.carParkingAvailable === 'boolean'
          ? hotel.parking.carParkingAvailable
          : null,
      complimentary:
        typeof hotel?.parking?.complimentaryDailySelfParking === 'boolean'
          ? hotel.parking.complimentaryDailySelfParking
          : null,
      description: plainOfficialText(hotel?.parking?.parkingDescription),
    },
  }
}

export async function fetchHotels(city, date) {
  const [lat, lon] = cities[city]
  const data = await postJson('/graphql/v1/hotels', {
    operationName: 'GetHotelDetails',
    variables: {
      detailsInput: {
        rebrandStartDate: date,
        geoLocation: { lat, lon, radius: 100 },
        geoLocationDistance: {
          distanceType: 'STRAIGHT_LINE',
          distanceUnit: 'KM',
        },
        size: 120,
        fallbackSearch: {
          minHotels: 1,
          maxRadius: 100,
          incrementRadiusBy: 70,
        },
        sortBy: 'DISTANCE',
      },
    },
    query: hotelQuery,
  })
  const hotels = data?.data?.getHotels?.hotelInfo
  if (!Array.isArray(hotels) || !hotels.length)
    throw Error('官网未返回酒店列表')
  return hotels
    .filter((hotel) => /^[A-Z0-9]{5}$/.test(hotel.hotelCode))
    .map((hotel) => {
      const latitude = Number(hotel.profile?.latLong?.lat)
      const longitude = Number(hotel.profile?.latLong?.lon)
      return {
        id: hotel.hotelCode,
        name: hotel.profile?.name || hotel.hotelCode,
        introduction: parseHotelIntro(hotel),
        ...(Number.isFinite(latitude) && Number.isFinite(longitude)
          ? { latitude, longitude }
          : {}),
      }
    })
}

export function parseOffers(hotels, payload) {
  const offers = Array.isArray(payload?.hotels) ? payload.hotels : []
  if (!offers.length) throw Error('官网未返回酒店报价')
  const byId = new Map(offers.map((offer) => [offer.hotelMnemonic, offer]))
  const amount = (value) => {
    const number = Number(value)
    return Number.isFinite(number) && number > 0 ? number : null
  }
  const rows = hotels.map((hotel) => {
    const offer = byId.get(hotel.id)
    const points = amount(offer?.lowestPointsOnlyCost?.points)
    return {
      id: hotel.id,
      name: hotel.name,
      points: points == null ? null : Math.round(points),
      status: points != null ? 'available' : offer ? 'unavailable' : 'unknown',
      ...(Number.isFinite(hotel.latitude) && Number.isFinite(hotel.longitude)
        ? { latitude: hotel.latitude, longitude: hotel.longitude }
        : {}),
    }
  })
  const cashRows = hotels.flatMap((hotel) => {
    const offer = byId.get(hotel.id)
    const total = amount(
      offer?.lowestCashOnlyCost?.amountAfterTax ??
        offer?.lowestCashOnlyCost?.baseAmount,
    )
    return total == null
      ? []
      : [
          {
            id: hotel.id,
            name: hotel.name,
            cash: Math.round(total),
            currency: offer.propertyCurrency || 'CNY',
          },
        ]
  })
  return {
    rows,
    count: hotels.length,
    cashRows,
    cashCount: hotels.length,
  }
}

export async function fetchOffers(city, date, hotels) {
  const endDate = addDays(date, 1)
  const payload = await postJson(
    '/availability/v3/hotels/offers?fieldset=summary,summary.rateRanges',
    {
      hotelMnemonics: hotels.map((hotel) => hotel.id),
      radius: null,
      maxRadius: null,
      minHotels: 1,
      incrementRadiusBy: null,
      distanceUnit: 'KM',
      distanceType: 'STRAIGHT_LINE',
      startDate: date,
      endDate,
      geoLocation: null,
      products: [
        {
          productCode: 'SR',
          startDate: date,
          endDate,
          quantity: 1,
          guestCounts: [{ otaCode: 'AQC10', count: 2 }],
        },
      ],
      rates: { ratePlanCodes: [{ internal: 'IVANI' }] },
      options: { summary: { includeTaxDetails: true } },
    },
  )
  return parseOffers(hotels, payload)
}

export async function fetchCity(city, date, cash = false) {
  const hotels = await fetchHotels(city, date)
  const quotes = await fetchOffers(city, date, hotels)
  return cash
    ? { rows: quotes.cashRows, count: quotes.cashCount }
    : { rows: quotes.rows, count: quotes.count }
}

export function parseCard({ id, title, price, unavailable }, cash) {
  if (!/^[A-Z0-9]{5}$/.test(id) || !title) return
  const name = title.replace(/^[a-zA-Z &®™]+(?=[\u3400-\u9fff])/, '').trim()
  const values = price.match(
    /(?:^|\n)([\d,]+(?:\.\d+)?)\s*\n(积分|[A-Z]{3})\s*\//,
  )
  const amount = values ? Number(values[1].replaceAll(',', '')) : null
  if (cash)
    return amount > 0 && values[2] !== '积分'
      ? { id, name, cash: amount, currency: values[2] }
      : undefined
  const points = amount > 0 && values[2] === '积分' ? amount : null
  return {
    id,
    name,
    points,
    status: points ? 'available' : unavailable ? 'unavailable' : 'unknown',
  }
}
