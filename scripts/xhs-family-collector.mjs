import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'

const BRANDS = [
  '洲至奢选',
  '皇冠假日',
  '智选假日',
  '套房假日',
  '假日酒店',
  '金普顿',
  '英迪格',
  '洲际',
  '丽晶',
  '华邑',
  '逸衡',
  '筑格',
  '佳阁',
  '假日',
  'voco',
].sort((a, b) => b.length - a.length)

const GENERIC = [
  '国际',
  '大酒店',
  '酒店',
  '度假村',
  '度假酒店',
  '行政公寓',
  '公寓',
  '中心',
  '广场',
  '花园',
  '机场',
  '商务区',
  '旅游度假区',
].sort((a, b) => b.length - a.length)

const NICKNAME_HOTELS = {
  深坑酒店: 'SHGHE',
  深坑洲际: 'SHGHE',
  世茂深坑: 'SHGHE',
  上海深坑: 'SHGHE',
  长风华邑: 'SHASC',
  天房洲际: 'SYXIC',
  海棠湾天房洲际: 'SYXIC',
  仁恒皇冠: 'SYXCR',
  海棠湾仁恒皇冠: 'SYXCR',
  贝尔蒙: 'SYXBM',
  贝尔蒙洲际: 'SYXBM',
  半山半岛洲际: 'SYXHA',
}

export const CITY_TARGETS = {
  上海: 5,
  北京: 5,
  三亚: 5,
  深圳: 5,
  广州: 5,
  杭州: 5,
  成都: 5,
  香港: 5,
  东京: 5,
  大阪: 5,
  新加坡: 5,
  曼谷: 5,
  普吉岛: 5,
  巴厘岛: 5,
  南京: 4,
  苏州: 4,
  重庆: 4,
  厦门: 4,
  福州: 4,
  珠海: 4,
  青岛: 4,
  武汉: 4,
  长沙: 4,
  西安: 4,
  昆明: 4,
  海口: 4,
  澳门: 4,
  首尔: 4,
  京都: 4,
  吉隆坡: 4,
  伦敦: 4,
  巴黎: 4,
  悉尼: 4,
  纽约: 4,
  大理: 3,
  丽江: 3,
  天津: 3,
  大连: 3,
  宁波: 3,
  无锡: 3,
  台北: 3,
}

const FAMILY =
  /(亲子|儿童|孩子|宝宝|小朋友|带娃|遛娃|一家老小|老小|全家|小孩|幼儿|婴儿|月龄|母婴|亲子房|儿童乐园|儿童泳池|儿童池|宝宝椅|婴儿床|床围|儿童用品|儿童早餐|儿童餐|亲子活动|儿童活动|手作|手工|研学|托管|水上乐园|戏水|赶海|小男孩|小女孩)/

const RISK =
  /(不推荐|避雷|失望|差评|差劲|较差|体验差|不好|不方便|不舒服|不值|太差|糟糕|老旧|陈旧|发霉|潮湿|异味|噪音|隔音差|不干净|卫生一般|排队|拥挤|额外收费|另收费|收费项目多|预约难|不太够|太少|很少开放|设施很少|很小|较小|简陋|故障|关闭|暂停|不给|无法调节|无法使用|不适合小宝宝|不适合小月龄|慎选|踩坑|避坑|吐槽|不满|可惜|遗憾|无奈|崩溃|无语|难吃|冷淡|敷衍|一般，|一般。)/g

const CLEAR_POSITIVE_RISK =
  /(收费项目很少|收费(?:还|也)?很合理|项目收费.{0,6}合理|不敷衍|不拥挤|不吵|没有异味|不踩雷|不算特别大.{0,8}(?:够用|足够|挺好|不错)|为了避免拥挤|躲开(?:市区)?人挤人)/g

const NOISE =
  /(招聘|销售部|市场传讯|试睡招募|免费抽|抽奖|转让|代订|房券|便宜出|折扣出|特价出|酒店集团会员攻略|积分攻略)/

const ROUNDUP = /(合集|盘点|榜单|\d+\s*家|多家|推荐合集|酒店推荐|帮选)/

const FACILITIES = {
  kidsClub:
    /儿童乐园|儿童俱乐部|儿童活动|亲子活动|手作|手工|DIY|研学|托管|亲子课堂/i,
  room: /亲子房|儿童房|主题房|婴儿床|床围|宝宝椅|儿童用品|亲子床|加床/,
  pool: /儿童池|儿童泳池|戏水|泡池|泳池|水上乐园/,
  meal: /儿童餐|儿童早餐|宝宝餐|辅食|儿童餐具/,
  beach: /沙滩|赶海|挖沙|海边|礁石/,
  service:
    /儿童礼遇|入住礼|亲子礼|亲子洗漱|儿童洗漱|小礼物|工作人员.{0,8}(?:孩子|小朋友)|对孩子|亲子服务/,
}

const FACILITY_LABELS = {
  kidsClub: '儿童乐园/活动',
  room: '亲子房/儿童用品',
  pool: '儿童戏水/泳池',
  meal: '儿童餐食',
  beach: '沙滩/赶海',
  service: '亲子服务/礼遇',
}

const norm = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[\s|｜·•\-—_#，。！？、：:；;（）()【】[\]“”"'‘’]/g, '')

const clip = (value, max = 110) => {
  const text = String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > max ? text.slice(0, max) + '…' : text
}

function todayString() {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
  }).format(new Date())
}

function parseDate(raw, today = todayString()) {
  const text = String(raw || '')
    .trim()
    .replace(/^编辑于\s*|^发布于\s*/, '')
  let date = ''
  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (match) {
    date = `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`
  } else if ((match = text.match(/^(\d{1,2})-(\d{1,2})$/))) {
    let year = Number(today.slice(0, 4))
    const candidate = `${year}-${match[1].padStart(2, '0')}-${match[2].padStart(2, '0')}`
    if (candidate > today) year--
    date = `${year}-${match[1].padStart(2, '0')}-${match[2].padStart(2, '0')}`
  } else if (/刚刚|分钟前|小时前/.test(text)) {
    date = today
  } else if (/昨天/.test(text)) {
    date = shiftDate(today, -1)
  } else if (/前天/.test(text)) {
    date = shiftDate(today, -2)
  } else if ((match = text.match(/^(\d{1,2})天前$/))) {
    date = shiftDate(today, -Number(match[1]))
  }
  const year = date.slice(0, 4)
  return {
    date,
    eligible: year === '2025' || year === '2026',
  }
}

function shiftDate(date, delta) {
  const value = new Date(date + 'T12:00:00+08:00')
  value.setUTCDate(value.getUTCDate() + delta)
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
  }).format(value)
}

const aliasCache = new Map()

function rawAliases(city, hotel) {
  const key = city + ':' + hotel.id
  if (aliasCache.has(key)) return aliasCache.get(key)
  const full = norm(hotel.name)
  const noCity = full.split(norm(city)).join('')
  const aliases = new Set([full])
  if (noCity.length >= 4) aliases.add(noCity)

  const hotelBrands = BRANDS.filter((brand) => noCity.includes(norm(brand)))
  let residual = noCity
  for (const brand of BRANDS) residual = residual.split(norm(brand)).join('|')
  for (const generic of GENERIC)
    residual = residual.split(norm(generic)).join('|')
  const tokens = residual.split('|').filter((part) => part.length >= 2)

  for (const brand of hotelBrands) {
    for (const token of tokens) {
      aliases.add(token + brand)
      aliases.add(brand + token)
      aliases.add(token + brand + '酒店')
      for (const length of [2, 3, 4]) {
        if (token.length > length) {
          const tail = token.slice(-length)
          aliases.add(tail + brand)
          aliases.add(brand + tail)
        }
      }
    }
  }
  const noSuffix = noCity.replace(
    /(行政公寓|度假酒店|大酒店|酒店|公寓|度假村)$/,
    '',
  )
  if (noSuffix.length >= 4) aliases.add(noSuffix)
  const result = [...aliases].filter((alias) => alias.length >= 3)
  aliasCache.set(key, result)
  return result
}

function cityHotels(directory, city) {
  return (directory[city] || []).filter((hotel) =>
    norm(hotel.name).includes(norm(city)),
  )
}

function matchCityHotel(directory, city, text) {
  const value = norm(text)
  if (!value) return null
  const hotels = cityHotels(directory, city)
  for (const [nickname, id] of Object.entries(NICKNAME_HOTELS)) {
    if (value.includes(norm(nickname))) {
      const hotel = hotels.find((item) => item.id === id)
      if (hotel) return { hotel, score: norm(nickname).length + 100 }
    }
  }
  const found = []
  for (const hotel of hotels) {
    let best = 0
    for (const alias of rawAliases(city, hotel)) {
      if (alias.length > best && value.includes(alias)) best = alias.length
    }
    if (best) found.push({ hotel, score: best })
  }
  found.sort((a, b) => b.score - a.score)
  return found[0]?.score >= 4 ? found[0] : null
}

function splitSentences(text) {
  return String(text || '')
    .replace(/#[^#\s]+/g, ' ')
    .split(/[\n\r。！？!?；;]+/)
    .map((sentence) => sentence.replace(/\s+/g, ' ').trim())
    .filter((sentence) => sentence.length >= 8)
}

function isRisk(sentence) {
  const cleaned = String(sentence || '').replace(CLEAR_POSITIVE_RISK, '')
  return new RegExp(RISK.source).test(cleaned)
}

function extractEvidence(city, hotel, directory, title, desc, comments = []) {
  const aliases = rawAliases(city, hotel)
  const titleNorm = norm(title)
  const paragraphHasHotel = (paragraph) => {
    const value = norm(paragraph)
    return aliases.some((alias) => value.includes(alias))
  }
  const paragraphs = String(desc || '')
    .split(/\n+/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
  const hotelParagraphs = paragraphs.filter(paragraphHasHotel)
  const titleHasHotel = aliases.some((alias) => titleNorm.includes(alias))
  const scope =
    titleHasHotel && !ROUNDUP.test(title)
      ? String(desc || '')
      : hotelParagraphs.join('\n')
  const familySentences = [
    ...(FAMILY.test(title) ? [title] : []),
    ...splitSentences(scope).filter((sentence) => FAMILY.test(sentence)),
  ]
  const highlights = []
  const cautions = []
  for (const sentence of familySentences) {
    if (isRisk(sentence)) cautions.push(clip(sentence))
    else highlights.push(clip(sentence))
  }
  const allText = `${title}\n${scope}`
  const facilities = Object.entries(FACILITIES)
    .filter(([, pattern]) => pattern.test(allText))
    .map(([key]) => key)
  const commentHighlights = comments
    .filter(
      (comment) =>
        FAMILY.test(comment) ||
        /(房|餐|泳池|乐园|服务|床|礼遇)/.test(comment),
    )
    .slice(0, 2)
    .map((comment) => clip(comment, 85))

  return {
    scopeHasHotel:
      (titleHasHotel && !ROUNDUP.test(title)) || hotelParagraphs.length > 0,
    highlights: [...new Set(highlights)].slice(0, 3),
    cautions: [...new Set(cautions)].slice(0, 2),
    facilities,
    comments: commentHighlights,
  }
}

function officialAuthor(author, hotel) {
  const value = norm(author)
  if (!value) return false
  if (hotel && value.includes(norm(hotel.name))) return true
  return (
    value.length <= 20 &&
    /(酒店|文旅|度假区|洲际|华邑|假日|智选|英迪格|voco)$/.test(value)
  )
}

export function buildQueries(city) {
  return [
    `${city} 洲际旗下 亲子酒店`,
    `${city} IHG 亲子酒店`,
    `${city} 亲子酒店 皇冠假日 假日 英迪格`,
    `${city} 洲际旗下 酒店 带娃 遛娃 入住体验`,
  ]
}

async function readCards(tab) {
  return tab.playwright.evaluate(() =>
    [...document.querySelectorAll('.note-item[data-note-id]')]
      .map((element, index) => {
        const id = element.getAttribute('data-note-id') || ''
        if (!id || id.includes('#')) return null
        return {
          id,
          index,
          cover:
            element.querySelector('a.cover')?.getAttribute('href') || '',
          title:
            element.querySelector('a.title')?.innerText?.trim() ||
            element.querySelector('a.title')?.textContent?.trim() ||
            '',
          author:
            element.querySelector('.author .name')?.textContent?.trim() || '',
          dateText:
            element.querySelector('.author .time')?.textContent?.trim() || '',
          likes:
            element.querySelector('.like-wrapper .count')?.textContent?.trim() ||
            '0',
        }
      })
      .filter(Boolean),
  )
}

async function openSearch(tab, query) {
  await tab.goto(
    'https://www.xiaohongshu.com/search_result?keyword=' +
      encodeURIComponent(query) +
      '&type=51',
  )
  await tab.playwright
    .locator('.note-item')
    .first()
    .waitFor({ state: 'visible', timeout: 12000 })
    .catch(() => {})
  await tab.playwright.waitForTimeout(650)
  await tab.scroll([220, 320], 'down', 2)
  await tab.playwright.waitForTimeout(900)
}

async function returnToSearch(tab) {
  await tab.pressKey(null, 'Escape').catch(() => {})
  await tab.playwright.waitForTimeout(260)
}

async function readOpenDetail(tab, id, cardTitle) {
  await tab.playwright.waitForTimeout(560)
  for (let attempt = 0; attempt < 3; attempt++) {
    const script = `(() => {
      const noteId = ${JSON.stringify(id)};
      return {
        url: location.href,
        title: document.querySelector('#detail-title')?.innerText?.trim() || '',
        desc: document.querySelector('#detail-desc')?.innerText?.trim() || '',
        author:
          document.querySelector('.author-container .username')?.innerText?.trim() ||
          document.querySelector('.author-wrapper .username')?.innerText?.trim() ||
          '',
        dateText:
          document.querySelector('.bottom-container .date')?.innerText?.trim() ||
          '',
        comments: [...document.querySelectorAll(
          '.comment-item .content,.parent-comment .content',
        )]
          .map((node) => node.innerText.trim())
          .filter(Boolean)
          .slice(0, 12),
        currentNoteId: noteId,
      };
    })()`
    const detail = await tab.playwright.evaluate(script)
    const wanted = norm(cardTitle).slice(0, 7)
    if (
      detail.url.includes(id) &&
      detail.desc &&
      detail.title &&
      wanted &&
      norm(detail.title).includes(wanted)
    )
      return detail
    await tab.playwright.waitForTimeout(300)
  }
  return null
}

function rankHotel(city, group) {
  const notes = [...group.notes].sort((a, b) =>
    b.date.localeCompare(a.date),
  )
  const facilities = [
    ...new Set(notes.flatMap((note) => note.facilities || [])),
  ]
  const highlights = [
    ...new Set(notes.flatMap((note) => note.highlights || [])),
  ]
  const cautions = [
    ...new Set(notes.flatMap((note) => note.cautions || [])),
  ]
  const newest = notes[0]?.date || ''
  const recency =
    newest >= '2026-10-01'
      ? 20
      : newest >= '2026-06-01'
        ? 16
        : newest >= '2026-01-01'
          ? 12
          : 7
  const score =
    Math.min(notes.length, 4) * 22 +
    facilities.length * 4 +
    recency +
    (highlights.length ? 4 : 0) +
    (cautions.length ? 2 : 0)
  return {
    id: group.hotel.id,
    name: group.hotel.name,
    brand: group.brand,
    score,
    noteCount: notes.length,
    newestDate: newest,
    highlights: highlights.slice(0, 4),
    cautions: cautions.slice(0, 3),
    facilities,
    facilityLabels: facilities.map((key) => FACILITY_LABELS[key]),
    notes: notes.map((note) => ({
      id: note.id,
      title: note.title,
      author: note.author,
      date: note.date,
      url: note.url,
      likes: note.likes,
      highlights: note.highlights,
      cautions: note.cautions,
      facilities: note.facilities,
    })),
  }
}

export async function collectCity({
  tab,
  directory,
  city,
  target = CITY_TARGETS[city] || 3,
  maxOpened = 4,
  paceMs = 10000,
  queryPauseMs = 30000,
  queryOffset = 0,
  queryCount = 1,
  previous = null,
}) {
  const queries = buildQueries(city).slice(
    queryOffset,
    queryOffset + queryCount,
  )
  const groups = new Map()
  const tried = new Set()
  const attempts = [...(previous?.attempts || [])]
  const debug = []
  let openedTotal = previous?.opened || 0

  for (const hotel of previous?.hotels || []) {
    const group = {
      hotel: { id: hotel.id, name: hotel.name },
      brand: hotel.brand || '',
      notes: (hotel.notes || []).map((note) => ({
        ...note,
        highlights: note.highlights || [],
        cautions: note.cautions || [],
        facilities: note.facilities || [],
      })),
    }
    groups.set(hotel.id, group)
    for (const note of group.notes) tried.add(note.id)
  }

  for (const query of queries) {
    if (groups.size >= target) break
    await openSearch(tab, query)
    const cards = await readCards(tab)
    const eligible = cards
      .map((card) => ({
        ...card,
        ...parseDate(card.dateText),
      }))
      .filter(
        (card) =>
          card.eligible && !NOISE.test(card.title) && !tried.has(card.id),
      )
    const direct = eligible.filter(
      (card) =>
        matchCityHotel(directory, city, card.title) &&
        (FAMILY.test(card.title) ||
          /测评|入住体验|实测|真实入住/.test(card.title)),
    )
    const broad = eligible.filter(
      (card) =>
        !matchCityHotel(directory, city, card.title) &&
        FAMILY.test(card.title),
    )
    const ordered = [...direct, ...broad]
    let openedHere = 0

    for (const card of ordered) {
      if (openedTotal >= maxOpened || groups.size >= target) break
      if (openedHere >= 7 || officialAuthor(card.author)) continue
      const titleMatch = matchCityHotel(directory, city, card.title)
      const existing = titleMatch
        ? groups.get(titleMatch.hotel.id)?.notes.length || 0
        : 0
      if (titleMatch && existing >= 2 && groups.size < target) continue
      tried.add(card.id)
      openedTotal++
      openedHere++
      let detail = null
      try {
        if (card.cover) {
          await tab.goto(
            new URL(card.cover, 'https://www.xiaohongshu.com').href,
          )
        } else {
          await tab.playwright
            .locator(`.note-item[data-note-id="${card.id}"] a.cover`)
            .click({ force: true, timeout: 3000 })
        }
        detail = await readOpenDetail(tab, card.id, card.title)
      } catch (error) {
        debug.push({
          id: card.id,
          title: card.title,
          error: String(error?.message || error).slice(0, 90),
        })
      }

      if (detail) {
        const parsedDate = parseDate(detail.dateText)
        const match = matchCityHotel(
          directory,
          city,
          `${detail.title}\n${detail.desc}`,
        )
        const official = officialAuthor(
          detail.author || card.author,
          match?.hotel,
        )
        if (
          match &&
          parsedDate.eligible &&
          !NOISE.test(detail.title) &&
          !official
        ) {
          const evidence = extractEvidence(
            city,
            match.hotel,
            directory,
            detail.title,
            detail.desc,
            detail.comments,
          )
          debug.push({
            id: card.id,
            title: detail.title,
            author: detail.author || card.author,
            date: parsedDate.date,
            hotel: match.hotel.id,
            scope: evidence.scopeHasHotel,
            highlights: evidence.highlights.length,
            cautions: evidence.cautions.length,
          })
          if (
            evidence.scopeHasHotel &&
            (evidence.highlights.length || evidence.cautions.length)
          ) {
            const key = match.hotel.id
            if (!groups.has(key)) {
              const brand =
                BRANDS.find((item) => norm(match.hotel.name).includes(norm(item))) ||
                ''
              groups.set(key, {
                hotel: match.hotel,
                brand,
                notes: [],
              })
            }
            const group = groups.get(key)
            if (!group.notes.some((note) => note.id === card.id)) {
              group.notes.push({
                id: card.id,
                title: detail.title || card.title,
                author: detail.author || card.author,
                date: parsedDate.date,
                url: `https://www.xiaohongshu.com/explore/${card.id}`,
                likes: card.likes,
                highlights: evidence.highlights,
                cautions: evidence.cautions,
                facilities: evidence.facilities,
              })
            }
          }
        } else {
          debug.push({
            id: card.id,
            title: detail.title,
            author: detail.author || card.author,
            dateText: detail.dateText,
            eligible: parsedDate.eligible,
            hotel: match?.hotel?.id || '',
            official,
          })
        }
      } else if (!debug.some((item) => item.id === card.id)) {
        debug.push({ id: card.id, title: card.title, error: 'detail-not-ready' })
      }
      if (paceMs > 0) await tab.playwright.waitForTimeout(paceMs)
    }
    attempts.push({
      queryIndex: buildQueries(city).indexOf(query),
      query,
      cardsSeen: cards.length,
      opened: openedHere,
      hotels: groups.size,
    })
    if (queryPauseMs > 0)
      await tab.playwright.waitForTimeout(queryPauseMs)
  }

  const hotels = [...groups.values()]
    .map((group) => rankHotel(city, group))
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.noteCount - a.noteCount ||
        b.newestDate.localeCompare(a.newestDate),
    )
    .slice(0, target)

  return {
    city,
    target,
    status:
      hotels.length >= target
        ? 'complete'
        : hotels.length
          ? 'partial'
          : 'insufficient',
    opened: openedTotal,
    attempts,
    debug,
    hotels,
  }
}

function moduleText(data) {
  return (
    '// 由 scripts/xhs-family-collector.mjs 生成；只保存公开笔记摘要与稳定链接。\n' +
    'export const familyHotelsData = ' +
    JSON.stringify(data, null, 2) +
    '\n'
  )
}

export async function saveFamilyData(data) {
  await mkdir('.cache', { recursive: true })
  const jsonPath = '.cache/family-hotels-xhs.json'
  const suffix = Date.now() + '-' + Math.random().toString(36).slice(2)
  const tempPath = jsonPath + '.' + suffix + '.tmp'
  await writeFile(tempPath, JSON.stringify(data, null, 2))
  await rename(tempPath, jsonPath)
  const modulePath = 'src/family-hotels-data.js'
  const moduleTemp = modulePath + '.' + suffix + '.tmp'
  await writeFile(moduleTemp, moduleText(data))
  await rename(moduleTemp, modulePath)
}

export async function loadFamilyData() {
  try {
    return JSON.parse(await readFile('.cache/family-hotels-xhs.json', 'utf8'))
  } catch {
    return {
      updatedAt: todayString(),
      rule: {
        years: [2025, 2026],
        queries: '城市 + 洲际旗下/IHG/亲子酒店，覆盖 IHG 全部品牌',
        hotelMatch: '仅匹配 IHG 官网酒店目录中的具体酒店',
        reviewRule:
          '排除商家官号与空泛合集；保留已打开正文且含明确亲子原句的个人笔记',
        ranking:
          '按有效笔记数、亲子设施覆盖、最近发布时间综合排序，每城最多 3–5 家',
      },
      cityTargets: CITY_TARGETS,
      cities: {},
    }
  }
}

export async function loadDirectory() {
  return JSON.parse(
    await readFile('.cache/ihg-city-directory.json', 'utf8'),
  )
}
