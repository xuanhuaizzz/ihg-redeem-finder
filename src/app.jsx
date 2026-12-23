import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUpRight,
  CalendarDays,
  MapPin,
  Building2,
  Heart,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  RefreshCw,
  Pause,
  Clock3,
  Info,
  Smartphone,
  ArrowRight,
  X,
  TrendingDown,
  LoaderCircle,
  ArrowDownUp,
  Minus,
  Plus,
  LocateFixed,
} from 'lucide-react'
import {
  cities,
  today,
  addDays,
  shiftMonth,
  datesOf,
  weekday,
  monthTitle,
  shortDate,
  label,
  fmt,
  bookingUrl,
  chinaSpecialDays,
  lunarDate,
} from './shared'
import { familyCityView, familySearchUrl } from './family-hotels'
import './style.css'

const now = today(),
  limit = addDays(now, 349),
  firstMonth = now.slice(0, 7)
const months = Array.from({ length: 13 }, (_, i) =>
  shiftMonth(firstMonth, i),
).filter((m) => m <= limit.slice(0, 7))
const firstHotel = { id: 'SYXHA', name: '三亚半山半岛洲际度假酒店' }
const MAP_TAB = 0
const FAMILY_TAB = 1
const CALENDAR_TAB = 2
const COMPARE_TAB = 3
const SAVED_TAB = 4
const tabs = ['地图选酒店', '亲子酒店', '低分日历', '同城比价', '我的收藏']
const SCAN_WORKERS = 3
const MAP_RANGE_MAX_DAYS = 31
const time = (at) =>
  new Date(at).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Shanghai',
  })
const cashText = (c) =>
  c ? (c.currency === 'CNY' ? '¥' : c.currency + ' ') + fmt(c.cash) : '—'
const value = (c, p) => (c && p ? Math.round((c.cash * 10000) / p) : null)
const useSaved = (key, initial) => {
  const [v, set] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? initial
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(v))
    } catch {}
  }, [key, v])
  return [v, set]
}
async function api(
  route,
  city,
  date,
  cash = false,
  refresh = false,
  scan = false,
) {
  const response = await fetch(
    '/api/' +
      route +
      '?' +
      new URLSearchParams({
        city,
        date,
        cash: +cash,
        refresh: +refresh,
        scan: +scan,
      }),
    { headers: { 'X-Local-Search': '1' } },
  )
  if (!response.ok) throw Error('暂未取得官网报价')
  return response.json()
}
async function fetchHotelIntroduction(city, date, code) {
  const response = await fetch(
    '/api/hotel?' +
      new URLSearchParams({
        city,
        date,
        code,
      }),
    { headers: { 'X-Local-Search': '1' } },
  )
  if (!response.ok) throw Error('暂未取得 IHG 官网酒店介绍')
  return response.json()
}
function Picker({
  title,
  icon: Icon,
  show,
  children,
  kind,
  open,
  setOpen,
  disabled,
}) {
  const on = open === kind
  return (
    <div className={'field ' + kind}>
      <button
        className="pick"
        aria-expanded={on}
        disabled={disabled}
        onClick={() => setOpen(on ? '' : kind)}
      >
        <Icon size={21} />
        <span>
          <small>{title}</small>
          <b>{show}</b>
        </span>
        <ChevronDown size={16} />
      </button>
      {on && <div className="popover">{children}</div>}
    </div>
  )
}
function DatePicker({
  title,
  value,
  min,
  max,
  kind,
  open,
  setOpen,
  onChange,
  variant = '',
}) {
  const on = open === kind
  const [viewMonth, setViewMonth] = useState(value.slice(0, 7))
  useEffect(() => {
    if (on) setViewMonth(value.slice(0, 7))
  }, [on, value])
  const minMonth = min.slice(0, 7)
  const maxMonth = max.slice(0, 7)
  const availableMonths = months.filter(
    (month) => month >= minMonth && month <= maxMonth,
  )
  const monthIndex = availableMonths.indexOf(viewMonth)
  const days = datesOf(viewMonth)
  const todayAvailable = now >= min && now <= max
  const selectedLunar = lunarDate(value)
  const selectedHoliday = chinaSpecialDays[value]?.type === 'holiday'
  function moveMonth(delta) {
    const next = availableMonths[monthIndex + delta]
    if (next) setViewMonth(next)
  }
  function choose(day) {
    onChange(day)
    setOpen('')
  }
  return (
    <div className={'dateControl ' + variant}>
      <button
        type="button"
        className="dateTrigger"
        aria-haspopup="dialog"
        aria-expanded={on}
        aria-label={`${title} ${value} 农历${selectedLunar.text}${
          selectedHoliday ? ' ' + chinaSpecialDays[value].label : ''
        }`}
        onClick={() => setOpen(on ? '' : kind)}
      >
        <span>
          <small>{title}</small>
          <span className="dateTriggerValue">
            <b>{shortDate(value)}</b>
            <em
              className={
                'dateLunar' + (selectedHoliday ? ' holiday' : '')
              }
            >
              {selectedLunar.text}
            </em>
          </span>
        </span>
        <ChevronDown size={15} />
      </button>
      {on && (
        <div
          className="dateCalendar"
          role="dialog"
          aria-label={`${title}日历`}
        >
          <div className="dateCalHead">
            <button
              type="button"
              aria-label="上个月"
              disabled={monthIndex <= 0}
              onClick={() => moveMonth(-1)}
            >
              <ChevronLeft size={18} />
            </button>
            <strong>{monthTitle(viewMonth)}</strong>
            <button
              type="button"
              aria-label="下个月"
              disabled={monthIndex < 0 || monthIndex >= availableMonths.length - 1}
              onClick={() => moveMonth(1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="dateCalWeek" aria-hidden="true">
            {['一', '二', '三', '四', '五', '六', '日'].map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className="dateCalGrid">
            {Array.from({ length: weekday(days[0]) }, (_, index) => (
              <span key={'blank-' + index} />
            ))}
            {days.map((day) => {
              const disabled = day < min || day > max
              const special = chinaSpecialDays[day]
              const lunar = lunarDate(day)
              const selected = day === value
              return (
                <button
                  type="button"
                  key={day}
                  disabled={disabled}
                  aria-label={
                    label(day) +
                    ' 农历' +
                    lunar.text +
                    (special ? ' ' + special.label : '')
                  }
                  aria-pressed={selected}
                  className={
                    'dateCalDay' +
                    (selected ? ' selected' : '') +
                    (day === now ? ' today' : '') +
                    (special ? ' ' + special.type : '')
                  }
                  onClick={() => choose(day)}
                >
                  <span>{+day.slice(-2)}</span>
                  <small className="dateCalLunar">{lunar.dayName}</small>
                  {special && (
                    <i className={`specialPill ${special.type}`}>
                      {special.tag}
                    </i>
                  )}
                </button>
              )
            })}
          </div>
          <div className="dateCalFoot">
            <span>
              可选 {shortDate(min)} 至 {shortDate(max)}
            </span>
            <button
              type="button"
              disabled={!todayAvailable}
              onClick={() => choose(now)}
            >
              选今天
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
function Fav({ active, toggle }) {
  return (
    <button
      className={'icon fav ' + (active ? 'hearted' : '')}
      aria-label={active ? '取消收藏' : '收藏酒店'}
      title={active ? '取消收藏' : '收藏酒店'}
      onClick={toggle}
    >
      <Heart size={20} fill={active ? 'currentColor' : 'none'} />
    </button>
  )
}
function Out({ city, date, hotel, children, kind = 'action' }) {
  return (
    <a
      href={bookingUrl(city, date, hotel?.id)}
      target="_blank"
      rel="noopener noreferrer"
      className={kind}
    >
      {children}
      <ArrowUpRight size={17} />
    </a>
  )
}

const tileSize = 256
const mapZoomMin = 9
const mapZoomMax = 16
const project = (latitude, longitude, zoom) => {
  const world = tileSize * 2 ** zoom
  const lat = Math.max(-85.0511, Math.min(85.0511, latitude))
  return {
    x: ((longitude + 180) / 360) * world,
    y:
      ((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) *
      world,
  }
}
function mapShortName(name) {
  return name
    .replace(/洲际度假酒店|洲际酒店|酒店|度假村|度假酒店/g, '')
    .slice(0, 13)
}
const datesBetween = (from, to) => {
  const dates = []
  for (let d = from; d <= to; d = addDays(d, 1)) dates.push(d)
  return dates
}
function combineMapRows(dates, entries, directory) {
  const byId = new Map(
    directory.map((hotel) => [
      hotel.id,
      { hotel, byDate: new Map(), latitude: hotel.latitude, longitude: hotel.longitude },
    ]),
  )
  for (const date of dates) {
    for (const row of entries[date]?.rows || []) {
      const current = byId.get(row.id) || {
        hotel: row,
        byDate: new Map(),
        latitude: row.latitude,
        longitude: row.longitude,
      }
      current.hotel = { ...current.hotel, ...row }
      current.byDate.set(date, row)
      if (!Number.isFinite(current.latitude) && Number.isFinite(row.latitude))
        current.latitude = row.latitude
      if (!Number.isFinite(current.longitude) && Number.isFinite(row.longitude))
        current.longitude = row.longitude
      byId.set(row.id, current)
    }
  }
  return [...byId.values()].map(({ hotel, byDate, latitude, longitude }) => {
    const points = dates.map((date) => Number(byDate.get(date)?.points))
    const complete =
      points.length > 0 && points.every((point) => Number.isFinite(point) && point > 0)
    return {
      ...hotel,
      latitude,
      longitude,
      points: complete ? Math.round(points.reduce((sum, point) => sum + point, 0) / points.length) : null,
      mapAverage: dates.length > 1,
      mapComplete: complete,
      mapDateCount: dates.length,
    }
  })
}
function MapView({ city, hotels, selectedId, onSelect, onContinue, favoriteIds }) {
  const [zoom, setZoom] = useState(11)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [size, setSize] = useState({ width: 760, height: 480 })
  const drag = useRef(null)
  const center = cities[city]
  const centerPoint = project(center[0], center[1], zoom)
  const located = hotels.filter(
    (hotel) => Number.isFinite(hotel.latitude) && Number.isFinite(hotel.longitude),
  )
  const tileX = Math.floor(centerPoint.x / tileSize)
  const tileY = Math.floor(centerPoint.y / tileSize)
  const tiles = []
  const tileCount = 2 ** zoom
  for (let x = tileX - 2; x <= tileX + 2; x++) {
    for (let y = tileY - 2; y <= tileY + 2; y++) {
      if (y < 0 || y >= tileCount) continue
      tiles.push({ x, y, key: `${x}:${y}` })
    }
  }
  useEffect(() => {
    const element = document.querySelector('.mapViewport')
    if (!element) return
    const resize = () =>
      setSize({ width: element.clientWidth, height: element.clientHeight })
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const layerPosition = {
    transform: `translate(${size.width / 2 - centerPoint.x + pan.x}px, ${size.height / 2 - centerPoint.y + pan.y}px)`,
  }
  const markerPosition = (hotel) => {
    const point = project(hotel.latitude, hotel.longitude, zoom)
    return { left: point.x, top: point.y }
  }
  const changeZoom = (next) => {
    setZoom(Math.max(mapZoomMin, Math.min(mapZoomMax, next)))
    setPan({ x: 0, y: 0 })
  }
  const beginDrag = (event) => {
    if (event.target.closest('.mapMarker, .mapControls')) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    drag.current = { x: event.clientX, y: event.clientY, pan }
  }
  const moveDrag = (event) => {
    if (!drag.current) return
    setPan({
      x: drag.current.pan.x + event.clientX - drag.current.x,
      y: drag.current.pan.y + event.clientY - drag.current.y,
    })
  }
  const endDrag = () => {
    drag.current = null
  }
  return (
    <div className="mapPanel">
      <div className="mapViewport" onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
        <div className="mapLayer" style={layerPosition}>
          {tiles.map((tile) => (
            <img
              key={tile.key}
              className="mapTile"
              src={`/tiles/${zoom}/${((tile.x % tileCount) + tileCount) % tileCount}/${tile.y}.png`}
              alt=""
              draggable="false"
              style={{ left: tile.x * tileSize, top: tile.y * tileSize }}
            />
          ))}
          {located.map((hotel) => {
            const selected = hotel.id === selectedId
            const favorite = favoriteIds?.has(hotel.id)
            const points = hotel.points
            return (
              <button
                key={hotel.id}
                className={'mapMarker' + (selected ? ' selected' : '') + (favorite ? ' favorite' : '')}
                style={markerPosition(hotel)}
                onClick={() => onSelect(hotel)}
                title={`${hotel.name}${favorite ? ' · 已收藏' : ''} · ${points ? (hotel.mapAverage ? '平均 ' : '') + fmt(points) + ' 积分' : '暂无积分报价'}`}
                aria-label={`${hotel.name}${favorite ? '，已收藏' : ''}，${points ? (hotel.mapAverage ? '平均 ' : '') + fmt(points) + ' 积分' : '暂无积分报价'}`}
              >
                <span className="mapPinPrice">
                  {points ? (hotel.mapAverage ? '均值 ' : '') + fmt(points) : '—'}
                </span>
                <span className="mapPinName">
                  {favorite && <b className="mapFavorite" aria-hidden="true">★</b>}
                  {mapShortName(hotel.name)}
                </span>
              </button>
            )
          })}
        </div>
        <div className="mapControls" aria-label="地图控制">
          <button aria-label="放大地图" title="放大" onClick={() => changeZoom(zoom + 1)} disabled={zoom === mapZoomMax}>
            <Plus size={17} />
          </button>
          <button aria-label="缩小地图" title="缩小" onClick={() => changeZoom(zoom - 1)} disabled={zoom === mapZoomMin}>
            <Minus size={17} />
          </button>
          <button aria-label="重置地图" title="重置视野" onClick={() => { setZoom(11); setPan({ x: 0, y: 0 }) }}>
            <LocateFixed size={16} />
          </button>
        </div>
        <div className="mapHint">拖动地图 · 缩放查看酒店分布</div>
        {!located.length && <div className="mapEmpty">官网暂未返回酒店坐标，请查看下方酒店列表。</div>}
        <div className="mapAttribution">© OpenStreetMap contributors</div>
      </div>
      {selectedId && (
        <div className="mapSelectedAction">
          <span>已选择 {hotels.find((hotel) => hotel.id === selectedId)?.name}</span>
          <button className="action" onClick={onContinue}>查看按月积分</button>
        </div>
      )}
    </div>
  )
}
function FamilyHotelBoard({
  city,
  date,
  favoriteIds,
  onToggleFavorite,
  onOpenCalendar,
}) {
  const view = familyCityView(city)
  return (
    <section className="panel familyBoard" aria-label={`${city}亲子酒店`}>
      <div className="familyHead">
        <div>
          <span className="familyKicker">IHG 全品牌 · 小红书亲子样本</span>
          <h2>{city}亲子酒店</h2>
          <p>
            从 2025–2026 年公开笔记中筛选明确写到具体 IHG 酒店、且包含亲子原句的个人入住记录；商家官号和泛合集不单独计入。
          </p>
        </div>
        <div className={`familyStatus ${view.status}`}>
          <b>
            {view.hotels.length}/{view.target}
          </b>
          <small>{view.statusText}</small>
        </div>
      </div>

      <div className="familyRule">
        <span>检索口径</span>
        <p>
          “城市 + 洲际旗下 / IHG / 亲子酒店”，覆盖洲际、皇冠假日、假日、英迪格、voco、华邑、丽晶、智选假日等品牌；按有效笔记数、亲子设施关键词和最近发布时间排序。
        </p>
      </div>

      {view.hotels.length > 0 ? (
        <div className="familyList">
          {view.hotels.map((item, index) => (
            <article className="familyHotel" key={item.id}>
              <div className="familyHotelHead">
                <span className="familyRank">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div>
                  <div className="familyNameLine">
                    <h3>{item.name}</h3>
                    {item.brand && <em>{item.brand}</em>}
                    <small>{item.id}</small>
                  </div>
                  <p>
                    {item.noteCount} 条有效小红书笔记 · 最近更新{' '}
                    {item.newestDate || '—'}
                  </p>
                </div>
                <Fav
                  active={favoriteIds.has(item.id)}
                  toggle={() => onToggleFavorite(item)}
                />
              </div>

              {item.facilityLabels?.length > 0 && (
                <div className="familyFacilities">
                  {item.facilityLabels.map((label) => (
                    <span key={label}>{label}</span>
                  ))}
                </div>
              )}

              <div className="familyQuotes">
                {item.highlights?.slice(0, 2).map((quote) => (
                  <blockquote key={quote}>
                    <b>亲子体验</b>
                    {quote}
                  </blockquote>
                ))}
                {item.cautions?.slice(0, 2).map((quote) => (
                  <blockquote className="caution" key={quote}>
                    <b>需要留意</b>
                    {quote}
                  </blockquote>
                ))}
              </div>

              <div className="familyActions">
                <button
                  className="action"
                  onClick={() => onOpenCalendar(item)}
                >
                  <CalendarDays size={17} />
                  查看积分日历
                </button>
                <Out city={city} date={date} hotel={item} kind="familyOut">
                  IHG 官网
                </Out>
              </div>

              <details className="familySources" open={index === 0}>
                <summary>查看 {item.notes.length} 条小红书来源</summary>
                <ol>
                  {item.notes.map((note) => (
                    <li key={note.id}>
                      <a
                        href={note.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {note.title}
                      </a>
                      <small>
                        {note.author} · {note.date}
                        {note.likes ? ` · ${note.likes} 赞` : ''}
                      </small>
                      {note.cautions?.map((quote) => (
                        <p className="sourceCaution" key={quote}>
                          {quote}
                        </p>
                      ))}
                    </li>
                  ))}
                </ol>
              </details>
            </article>
          ))}
        </div>
      ) : (
        <div className="familyEmpty">
          <Building2 size={28} />
          <h3>
            {view.status === 'pending'
              ? '这个城市还未完成核验'
              : '暂未找到足够的亲子酒店证据'}
          </h3>
          <p>
            {view.status === 'pending'
              ? '后续会在较低检索频率下逐城补充；在此之前不会按酒店名称或品牌猜测亲子属性。'
              : '已尝试检索，但公开帖子中没有同时满足明确酒店、近期个人入住和亲子原句的结果。'}
          </p>
          <a
            href={familySearchUrl(city)}
            target="_blank"
            rel="noopener noreferrer"
          >
            打开小红书检索
            <ArrowUpRight size={16} />
          </a>
        </div>
      )}

      <div className="familyFoot">
        <span>核验日期 {view.updatedAt}</span>
        <span>只保存公开链接和原帖摘录，不保存登录态</span>
        <a
          href={familySearchUrl(city)}
          target="_blank"
          rel="noopener noreferrer"
        >
          在小红书继续检索
        </a>
      </div>
    </section>
  )
}
function HotelIntroModal({ state, city, date, onClose, onRetry }) {
  if (!state) return null
  const hotel = state.hotel
  const data = state.data
  const intro = data?.introduction || {}
  const openedAt = String(intro.openedAt || '').slice(0, 10)
  const petText =
    intro.petPolicy?.description ||
    (intro.petPolicy?.allowed === true
      ? '允许携带宠物'
      : intro.petPolicy?.allowed === false
        ? '不允许携带宠物'
        : '')
  const parkingText =
    intro.parking?.description ||
    (intro.parking?.available === true
      ? intro.parking?.complimentary === true
        ? '提供免费停车场'
        : '提供停车场'
      : intro.parking?.available === false
        ? '暂不提供停车场'
        : '')
  return (
    <div className="shade hotelIntroShade" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label="酒店介绍"
        className="panel modal hotelIntroCard"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          className="icon hotelIntroClose"
          aria-label="关闭酒店介绍"
          onClick={onClose}
        >
          <X />
        </button>
        <div className="introTop">
          <span className="introKicker">IHG 官网酒店介绍</span>
          <h2>{data?.name || hotel.name}</h2>
          <div className="introMetaPills">
            {intro.brand && <em>{intro.brand}</em>}
            <span>{hotel.id}</span>
            {intro.averageReview != null && (
              <span>
                {intro.averageReview.toFixed(1)} / 5
                {intro.reviewCount != null
                  ? ` · ${fmt(intro.reviewCount)} 条官网评价`
                  : ''}
              </span>
            )}
          </div>
        </div>
        {state.loading ? (
          <div className="introLoading" aria-live="polite">
            <LoaderCircle className="spin" size={24} />
            正在读取 IHG 官网酒店介绍…
          </div>
        ) : state.error ? (
          <div className="introError" role="alert">
            <p>{state.error}</p>
            <button className="action" onClick={onRetry}>
              重新获取
            </button>
          </div>
        ) : (
          <div className="introBody">
            {(intro.address || intro.phone || openedAt) && (
              <div className="introFacts">
                {intro.address && (
                  <div>
                    <MapPin size={17} />
                    <span>
                      <small>酒店地址</small>
                      <b>{intro.address}</b>
                    </span>
                  </div>
                )}
                {intro.phone && (
                  <div>
                    <Info size={17} />
                    <span>
                      <small>联系电话</small>
                      <b>{intro.phone}</b>
                    </span>
                  </div>
                )}
                {openedAt && (
                  <div>
                    <CalendarDays size={17} />
                    <span>
                      <small>开业日期</small>
                      <b>{openedAt}</b>
                    </span>
                  </div>
                )}
              </div>
            )}
            {intro.description ? (
              <div className="introDescription">
                {intro.description
                  .split(/\n{2,}/)
                  .filter(Boolean)
                  .map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))}
              </div>
            ) : (
              <p className="introMuted">
                IHG 官网暂未返回该酒店的介绍文字。
              </p>
            )}
            {intro.facilities?.length > 0 && (
              <section className="introSection">
                <h3>酒店设施</h3>
                <div className="introChips">
                  {intro.facilities.map((facility) => (
                    <span key={facility}>{facility}</span>
                  ))}
                </div>
              </section>
            )}
            {(petText || parkingText) && (
              <section className="introSection">
                <h3>入住提示</h3>
                {parkingText && (
                  <p>
                    <b>停车</b>
                    {parkingText}
                  </p>
                )}
                {petText && (
                  <p>
                    <b>宠物</b>
                    {petText}
                  </p>
                )}
              </section>
            )}
          </div>
        )}
        <div className="introFooter">
          <Out city={city} date={date} hotel={hotel} kind="introOfficialLink">
            在 IHG 官网查看
          </Out>
          <small>
            资料来自 IHG 中国官网公开接口，最终以官网实时页面为准。
          </small>
        </div>
      </section>
    </div>
  )
}
const linkParams = new URLSearchParams(location.search)
const initialCity = Object.hasOwn(cities, linkParams.get('city'))
  ? linkParams.get('city')
  : '三亚'
const linkDate = linkParams.get('date') || ''
const initialDate =
  /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(linkDate) &&
  linkDate >= now &&
  linkDate <= limit &&
  datesOf(linkDate.slice(0, 7)).includes(linkDate)
    ? linkDate
    : months[1] + '-10'
const initialHotel =
  initialCity === '三亚' && !linkParams.has('hotel') ? firstHotel : null
const initialTab =
  linkParams.get('mode') === '1'
    ? COMPARE_TAB
    : linkParams.get('mode') === '0'
      ? CALENDAR_TAB
      : MAP_TAB
function App() {
  const [tab, setTab] = useState(initialTab),
    [city, setCity] = useState(initialCity),
    [date, setDate] = useState(initialDate)
  const [mapMode, setMapMode] = useState('day')
  const [mapStart, setMapStart] = useState(now)
  const [mapEnd, setMapEnd] = useState(addDays(now, 6))
  const requestedHotel = useRef(linkParams.get('hotel'))
  const [phone, setPhone] = useState(null)
  async function showPhone() {
    showInfo('phone')
    const query = new URLSearchParams({
      city,
      date,
      mode: tab === COMPARE_TAB ? 1 : tab === MAP_TAB ? 2 : 0,
    })
    if (hotel) query.set('hotel', hotel.id)
    setPhone(null)
    try {
      const r = await fetch('/api/phone?' + query, {
        headers: { 'X-Local-Search': '1' },
      })
      setPhone(r.ok ? await r.json() : [])
    } catch {
      setPhone([])
    }
  }
  const [hotel, setHotel] = useState(initialHotel),
    [directory, setDirectory] = useState(initialHotel ? [initialHotel] : [])
  const [entries, setEntries] = useState({}),
    [rates, setRates] = useState({})
  const [mapSelected, setMapSelected] = useState(initialHotel)
  const [compareFilter, setCompareFilter] = useState('')
  const [mapSortDescending, setMapSortDescending] = useState(false)
  const [hotelIntro, setHotelIntro] = useState(null)
  const [open, changeOpen] = useState(''),
    [keyword, filter] = useState(''),
    [info, showInfo] = useState(false)
  const [favs, saveFavs] = useSaved('staypoints.favorites', [])
  const [weekend, setWeekend] = useState(false),
    [sort, setSort] = useState('积分从低到高'),
    [available, setAvailable] = useState(false)
  const [busy, loading] = useState(''),
    [running, run] = useState(false),
    [err, fail] = useState(''),
    [failed, setFailed] = useState([])
  const [cashBusy, setCashBusy] = useState(false),
    [cashError, setCashError] = useState(false),
    [mapBusy, setMapBusy] = useState(false),
    [mapError, setMapError] = useState(false)
  const gen = useRef(0),
    scan = useRef(0),
    cashGen = useRef(0),
    mapGen = useRef(0),
    introTask = useRef(0),
    busyDates = useRef(new Set()),
    bar = useRef(null),
    detail = useRef(null)
  const month = date.slice(0, 7),
    days = datesOf(month),
    valid = days.filter((d) => d >= now && d <= limit)
  const mapDates =
    mapMode === 'day' ? [mapStart] : datesBetween(mapStart, mapEnd)
  const setOpen = (v) => {
    filter('')
    changeOpen(v)
  }
  useEffect(() => {
    const outside = (e) => {
      if (!bar.current?.contains(e.target)) changeOpen('')
    }
    const key = (e) => {
      if (e.key === 'Escape') {
        setOpen('')
        showInfo(false)
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', key)
    }
  }, [])
  const offer = entries[date],
    rows = offer?.rows || [],
    get = (d) => entries[d]?.rows.find((r) => r.id === hotel?.id)
  const point = get(date)?.points,
    cash = rates[date]?.rows.find((r) => r.id === hotel?.id)
  const dateSpecial = chinaSpecialDays[date]
  const dateLunar = lunarDate(date)
  const nextDateLunar = lunarDate(addDays(date, 1))
  const ranked = valid
    .filter((d) => get(d)?.points && (!weekend || [4, 5].includes(weekday(d))))
    .sort((a, b) => get(a).points - get(b).points)
  const min = get(ranked[0])?.points,
    low = get(ranked[Math.floor(ranked.length / 3)])?.points
  const done = valid.filter((d) => entries[d]).length
  const stale = valid.filter((d) => entries[d]?.stale)
  const complete = valid.every(
    (d) => get(d)?.status === 'available' || get(d)?.status === 'unavailable',
  )
  function saveEntry(d, entry) {
    setEntries((prev) => ({ ...prev, [d]: entry }))
    if (Array.isArray(entry.cashRows)) {
      setRates((old) => ({
        ...old,
        [d]: {
          rows: entry.cashRows,
          count: entry.cashCount ?? entry.count,
          at: entry.at,
        },
      }))
    }
    setDirectory((old) => {
      const byId = new Map(old.map((x) => [x.id, x]))
      for (const item of entry.rows) byId.set(item.id, item)
      return [...byId.values()]
    })
    const requested = entry.rows.find((h) => h.id === requestedHotel.current)
    requestedHotel.current = null
    setHotel(
      (h) =>
        requested || h || entry.rows.find((x) => x.points) || entry.rows[0],
    )
    setFailed((f) => f.filter((x) => x !== d))
  }
  function pause() {
    scan.current++
    run(false)
  }
  function beginBusy(d) {
    busyDates.current.add(d)
    loading([...busyDates.current].at(-1) || d)
  }
  function endBusy(d, token = gen.current) {
    if (token !== gen.current) return
    busyDates.current.delete(d)
    loading([...busyDates.current].at(-1) || '')
  }
  async function fetchDay(
    d,
    refresh = false,
    token = gen.current,
    location = city,
    scanDay = false,
  ) {
    beginBusy(d)
    fail('')
    try {
      const entry = await api('day', location, d, false, refresh, scanDay)
      if (token === gen.current) saveEntry(d, entry)
      return true
    } catch {
      if (token === gen.current) {
        setFailed((f) => [...new Set([...f, d])])
        fail(shortDate(d) + ' 暂未取得官网报价，请重试或去官网核实。')
      }
      return false
    } finally {
      endBusy(d, token)
    }
  }
  async function fetchMapPeriod(refresh = false) {
    const task = ++mapGen.current
    setMapBusy(true)
    setMapError(false)
    let failedCount = 0
    try {
      for (const d of mapDates) {
        const hasCoordinates = entries[d]?.rows?.some(
          (item) => item.latitude != null && item.longitude != null,
        )
        if (!refresh && entries[d] && !entries[d].stale && hasCoordinates) continue
        try {
          const entry = await api('day', city, d, false, refresh || !hasCoordinates)
          if (task !== mapGen.current) return
          saveEntry(d, entry)
        } catch {
          failedCount++
        }
      }
      if (task === mapGen.current) {
        setMapError(failedCount > 0)
        setMapSelected((selected) => {
          const available = combineMapRows(mapDates, entries, directory)
          return available.find((item) => item.id === selected?.id) ||
            available.find((item) => Number.isFinite(item.latitude)) ||
            available[0] ||
            null
        })
      }
    } catch {
      if (task === mapGen.current) setMapError(true)
    } finally {
      if (task === mapGen.current) setMapBusy(false)
    }
  }
  async function getCash(d, refresh = false) {
    const task = ++cashGen.current
    setCashError(false)
    setCashBusy(true)
    try {
      const result = await api('day', city, d, true, refresh)
      if (task === cashGen.current) setRates((r) => ({ ...r, [d]: result }))
    } catch {
      if (task === cashGen.current) setCashError(true)
    } finally {
      if (task === cashGen.current) setCashBusy(false)
    }
  }
  useEffect(() => {
    if (tab === MAP_TAB || tab === FAMILY_TAB) return
    const token = ++gen.current
    pause()
    busyDates.current.clear()
    loading('')
    fail('')
    setFailed([])
    setEntries({})
    setRates({})
    const start = async () => {
      let cached = {}
      try {
        cached = await api('month', city, date)
      } catch {}
      if (token !== gen.current) return
      if (Object.keys(cached).length) {
        setEntries(cached)
        saveEntry(
          cached[date] ? date : Object.keys(cached)[0],
          cached[date] || Object.values(cached)[0],
        )
      }
      if (!cached[date] || cached[date].stale)
        await fetchDay(date, false, token, city)
    }
    start()
  }, [city, month, tab])
  useEffect(() => {
    if (tab !== MAP_TAB) return
    const needsQuery = mapDates.some((d) => {
      const entry = entries[d]
      return (
        !entry ||
        entry.stale ||
        !entry.rows?.some(
          (item) => item.latitude != null && item.longitude != null,
        )
      )
    })
    if (needsQuery) fetchMapPeriod()
  }, [city, tab, mapMode, mapStart, mapEnd])
  useEffect(() => {
    ++cashGen.current
    setCashBusy(false)
    setCashError(false)
  }, [date, city, tab])
  useEffect(() => {
    if (
      tab !== SAVED_TAB &&
      tab !== MAP_TAB &&
      tab !== FAMILY_TAB &&
      !entries[date] &&
      Object.keys(entries).length &&
      !busyDates.current.has(date) &&
      !failed.includes(date)
    )
      fetchDay(date)
  }, [date, city, tab, busy, running, entries, failed])
  useEffect(() => {
    if (
      (tab === CALENDAR_TAB || tab === COMPARE_TAB) &&
      offer &&
      (tab === COMPARE_TAB || point) &&
      !rates[date] &&
      !cashBusy &&
      !cashError
    ) {
      const timer = setTimeout(() => getCash(date), 400)
      return () => clearTimeout(timer)
    }
  }, [offer, tab, point, date, cashBusy, cashError])
  async function query() {
    if (running) {
      pause()
      return
    }
    if (tab === MAP_TAB) {
      await fetchMapPeriod(true)
      return
    }
    if (tab === COMPARE_TAB) {
      await Promise.all([fetchDay(date, true), getCash(date, true)])
      return
    }
    const missing = valid.filter((d) => !entries[d] || entries[d].stale)
    const todo = missing.length ? missing : valid
    if (todo.includes(date)) todo.unshift(...todo.splice(todo.indexOf(date), 1))
    const task = ++scan.current
    run(true)
    let cursor = 0,
      errors = 0,
      stopped = false
    const retry = []
    const worker = async () => {
      while (cursor < todo.length && !stopped && scan.current === task) {
        const d = todo[cursor++]
        if (busyDates.current.has(d)) continue
        const ok = await fetchDay(d, !missing.length, gen.current, city, true)
        if (scan.current !== task) break
        if (ok) {
          errors = 0
        } else {
          retry.push(d)
          if (++errors === 2) stopped = true
        }
      }
    }
    await Promise.all(
      Array.from({ length: Math.min(SCAN_WORKERS, todo.length) }, worker),
    )
    if (
      task === scan.current &&
      errors < 2 &&
      retry.length &&
      retry.length <= 2 &&
      todo.length > 2
    ) {
      for (const d of retry) {
        if (task !== scan.current) break
        await fetchDay(d, true, gen.current, city, true)
      }
    }
    if (task === scan.current) run(false)
  }
  function switchTab(t) {
    pause()
    introTask.current++
    setHotelIntro(null)
    setTab(t)
    setOpen('')
    fail('')
  }
  function chooseCity(c, h) {
    if (c !== city) {
      requestedHotel.current = null
      setCompareFilter('')
      setMapSortDescending(false)
      introTask.current++
      setHotelIntro(null)
      setSort('积分从低到高')
      setCity(c)
      setDirectory(h ? [h] : [])
      setEntries({})
      setRates({})
      setHotel(h || null)
      setMapSelected(h || null)
    } else if (h) setHotel(h)
    setOpen('')
  }
  function changeMonth(m) {
    if (months.includes(m) && m !== month) {
      pause()
      setDate(datesOf(m).find((d) => d >= now))
      setEntries({})
      setRates({})
    }
    setOpen('')
  }
  function chooseDate(d) {
    if (d === date) {
      if (!busy && !entries[d]) fetchDay(d)
      return
    }
    if (month !== d.slice(0, 7)) {
      setEntries({})
      setRates({})
    }
    setDate(d)
    setOpen('')
    if (tab === CALENDAR_TAB && window.innerWidth <= 820)
      requestAnimationFrame(() =>
        detail.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
        }),
      )
  }
  function chooseMapStart(d) {
    if (!d || d < now || d > limit) return
    setMapError(false)
    setMapStart(d)
    setMapEnd((current) => {
      const max = addDays(d, MAP_RANGE_MAX_DAYS - 1)
      return current < d ? d : current > max ? max : current
    })
  }
  function chooseMapEnd(d) {
    const max = addDays(mapStart, MAP_RANGE_MAX_DAYS - 1)
    if (!d || d < mapStart || d > max) return
    setMapError(false)
    setMapEnd(d)
  }
  function stepMapDay(delta) {
    const next = addDays(mapStart, delta)
    if (next < now || next > limit) return
    setOpen('')
    chooseMapStart(next)
  }
  async function showHotelIntro(item) {
    if (!item?.id) return
    setMapSelected(item)
    const task = ++introTask.current
    setHotelIntro({ hotel: item, loading: true, data: null, error: '' })
    try {
      const data = await fetchHotelIntroduction(city, date, item.id)
      if (task !== introTask.current) return
      setHotelIntro({ hotel: item, loading: false, data, error: '' })
    } catch {
      if (task !== introTask.current) return
      setHotelIntro({
        hotel: item,
        loading: false,
        data: null,
        error: '暂未取得 IHG 官网酒店介绍，请稍后重试。',
      })
    }
  }
  function toggle(h, place = city) {
    if (!h) return
    saveFavs((list) =>
      list.some((x) => x.id === h.id)
        ? list.filter((x) => x.id !== h.id)
        : [...list, { id: h.id, name: h.name, city: place }],
    )
  }
  const favorite = (h) => (
    <Fav active={favs.some((x) => x.id === h?.id)} toggle={() => toggle(h)} />
  )
  const match = (s) => s.toLowerCase().includes(keyword.trim().toLowerCase())
  const cityFavorites = new Set(
    favs.filter((x) => x.city === city).map((x) => x.id),
  )
  const filtered = directory
    .filter((h) => match(h.name + ' ' + h.id))
    .sort(
      (a, b) =>
        Number(cityFavorites.has(b.id)) - Number(cityFavorites.has(a.id)),
    )
  const locations = Object.keys(cities).filter(match)
  const pickProps = { open, setOpen }
  const find = (placeholder) => (
    <label className="filter">
      <Search size={16} />
      <input
        autoFocus={!!open}
        placeholder={placeholder}
        value={keyword}
        onChange={(e) => filter(e.target.value)}
      />
    </label>
  )
  const actionTitle =
    tab === MAP_TAB
      ? mapMode === 'range'
        ? '查询时间段价格'
        : '查询日期价格'
      : tab === COMPARE_TAB
        ? '查询比价'
      : running
        ? '暂停查询'
        : done === valid.length
          ? '刷新整月'
          : done > 1
            ? '继续查询'
            : '查询整月'
  const status = (d) =>
    !entries[d]
      ? failed.includes(d)
        ? '查询失败'
        : '待查询'
      : get(d)?.status === 'unavailable'
        ? '无积分房'
        : '暂无报价'
  const money = new Map(rates[date]?.rows.map((c) => [c.id, c]))
  const score = (h) => value(money.get(h.id), h.points)
  const list = rows
    .filter((r) => !available || r.points)
    .filter((r) =>
      (r.name + ' ' + r.id)
        .toLowerCase()
        .includes(compareFilter.trim().toLowerCase()),
    )
    .sort((a, b) => {
      if (sort === '兑换价值优先') return (score(b) || 0) - (score(a) || 0)
      if (sort === '现金从低到高')
        return (
          (money.get(a.id)?.cash || Infinity) -
          (money.get(b.id)?.cash || Infinity)
        )
      return (a.points || Infinity) - (b.points || Infinity)
    })
  const currencies = new Set([...money.values()].map((c) => c.currency))
  useEffect(() => {
    if (currencies.size > 1) setSort('积分从低到高')
  }, [currencies.size])
  const mapRows = combineMapRows(mapDates, entries, directory)
  const mapHotels = mapRows.length ? mapRows : directory
  const mapSortedHotels = mapHotels.slice().sort((a, b) => {
    if (a.points == null && b.points == null) return 0
    if (a.points == null) return 1
    if (b.points == null) return -1
    return mapSortDescending ? b.points - a.points : a.points - b.points
  })
  const selectedMapHotel =
    mapHotels.find((item) => item.id === mapSelected?.id) || mapSelected
  return (
    <>
      <header>
        <div className="wrap top">
          <button className="logo" onClick={() => switchTab(0)}>
            <img src="/mark.svg" alt="" />
            洲游<span>积分房助手</span>
          </button>
          <nav>
            {tabs.map((t, i) => (
              <button
                key={t}
                className={tab === i ? 'active' : ''}
                onClick={() => switchTab(i)}
              >
                {t}
              </button>
            ))}
          </nav>
          <div className="tools">
            {['localhost', '127.0.0.1'].includes(location.hostname) && (
              <button className="about phone" onClick={showPhone}>
                <Smartphone size={17} />
                手机查看
              </button>
            )}
            <button
              className="about"
              aria-label="查询说明"
              onClick={() => showInfo(true)}
            >
              <Info size={17} />
              <span>查询说明</span>
            </button>
          </div>
        </div>
      </header>
      <section className="hero">
        <div className="wrap">
          <div className="eyebrow">IHG ONE REWARDS</div>
          <h1>
            {[
              '地图选酒店',
              'IHG 亲子酒店',
              '积分房低分日历',
              '同城积分房比价',
              '我的收藏',
            ][tab]}
          </h1>
        </div>
      </section>
      <main className="wrap">
        {tab !== SAVED_TAB && (
          <div className="searchbar" ref={bar}>
            <Picker
              {...pickProps}
              kind="city"
              title="目的地"
              icon={MapPin}
              show={city}
            >
              {find('搜索城市')}
              <div className="places">
                {locations.map((c) => (
                  <button
                    key={c}
                    className={city === c ? 'chosen' : ''}
                    onClick={() => chooseCity(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
              {!locations.length && <p>暂无匹配城市</p>}
            </Picker>
            {tab === FAMILY_TAB && (
              <div className="familySearchNote">
                <Building2 size={21} />
                <span>
                  <b>亲子酒店榜</b>
                  <small>小红书 2025–2026 · IHG 全品牌</small>
                </span>
              </div>
            )}
            {tab === CALENDAR_TAB && (
              <Picker
                {...pickProps}
                kind="hotel"
                title="酒店"
                icon={Building2}
                show={hotel?.name || (busy ? '正在查找酒店…' : '选择酒店')}
              >
                {find('酒店名称或代码')}
                <div className="options">
                  {filtered.map((h) => {
                    const saved = cityFavorites.has(h.id)
                    return (
                      <button
                        key={h.id}
                        onClick={() => {
                          setHotel(h)
                          setOpen('')
                        }}
                        className={
                          (hotel?.id === h.id ? 'chosen ' : '') +
                          (saved ? 'favorite' : '')
                        }
                      >
                        <span className="optionName">
                          {saved && <em className="savedMark">★ 已收藏</em>}
                          <span>{h.name}</span>
                        </span>
                        <small>{h.id}</small>
                      </button>
                    )
                  })}
                  {!filtered.length && (
                    <p>{busy ? '正在查询官网酒店…' : '暂无匹配酒店'}</p>
                  )}
                </div>
              </Picker>
            )}
            {tab === CALENDAR_TAB ? (
              <Picker
                {...pickProps}
                kind="month"
                title="入住月份"
                icon={CalendarDays}
                show={monthTitle(month)}
              >
                <div className="places">
                  {months.map((m) => (
                    <button
                      key={m}
                      className={month === m ? 'chosen' : ''}
                      onClick={() => changeMonth(m)}
                    >
                      {monthTitle(m)}
                    </button>
                  ))}
                </div>
              </Picker>
            ) : tab === COMPARE_TAB ? (
              <div className="datePick datePickCustom">
                <CalendarDays size={21} />
                <DatePicker
                  title="入住日期 · 1 晚"
                  value={date}
                  min={now}
                  max={limit}
                  kind="compareDate"
                  open={open}
                  setOpen={setOpen}
                  onChange={chooseDate}
                  variant="compare"
                />
              </div>
            ) : tab === MAP_TAB ? (
              <div className="mapDate">
                <CalendarDays size={21} />
                <div className="mapDateContent">
                  <div className="mapModeSwitch" role="group" aria-label="地图价格范围">
                    <button
                      className={mapMode === 'day' ? 'chosen' : ''}
                      aria-pressed={mapMode === 'day'}
                      onClick={() => setMapMode('day')}
                    >
                      单日
                    </button>
                    <button
                      className={mapMode === 'range' ? 'chosen' : ''}
                      aria-pressed={mapMode === 'range'}
                      onClick={() => setMapMode('range')}
                    >
                      时间段
                    </button>
                  </div>
                  {mapMode === 'day' ? (
                    <div className="mapDayPicker">
                      <DatePicker
                        title="入住日期 · 1 晚"
                        value={mapStart}
                        min={now}
                        max={limit}
                        kind="mapStart"
                        open={open}
                        setOpen={setOpen}
                        onChange={chooseMapStart}
                        variant="mapDay"
                      />
                      <div className="mapDayShortcuts" aria-label="日期快捷切换">
                        <button
                          type="button"
                          className="mapDayStep"
                          disabled={mapStart <= now}
                          onClick={() => stepMapDay(-1)}
                        >
                          <ChevronLeft size={15} />
                          前一天
                        </button>
                        <button
                          type="button"
                          className="mapDayStep"
                          disabled={mapStart >= limit}
                          onClick={() => stepMapDay(1)}
                        >
                          后一天
                          <ChevronRight size={15} />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mapRangeDates">
                      <DatePicker
                        title="开始日期"
                        value={mapStart}
                        min={now}
                        max={limit}
                        kind="mapStart"
                        open={open}
                        setOpen={setOpen}
                        onChange={chooseMapStart}
                        variant="mapStart"
                      />
                      <span>至</span>
                      <DatePicker
                        title="结束日期"
                        value={mapEnd}
                        min={mapStart}
                        max={
                          addDays(mapStart, MAP_RANGE_MAX_DAYS - 1) < limit
                            ? addDays(mapStart, MAP_RANGE_MAX_DAYS - 1)
                            : limit
                        }
                        kind="mapEnd"
                        open={open}
                        setOpen={setOpen}
                        onChange={chooseMapEnd}
                        variant="mapEnd"
                      />
                    </div>
                  )}
                </div>
              </div>
            ) : null}
            {tab !== FAMILY_TAB && (
              <button
                className="search action"
                onClick={query}
                disabled={tab === MAP_TAB ? mapBusy : !!busy && !running}
              >
                {tab === MAP_TAB ? (
                  mapBusy ? <LoaderCircle className="spin" /> : <RefreshCw />
                ) : running ? (
                  <Pause />
                ) : busy ? (
                  <LoaderCircle className="spin" />
                ) : done === valid.length && tab === CALENDAR_TAB ? (
                  <RefreshCw />
                ) : (
                  <Search />
                )}
                {(tab === MAP_TAB ? mapBusy : busy) && !running
                  ? '查询中'
                  : actionTitle}
              </button>
            )}
          </div>
        )}
        {tab !== MAP_TAB &&
          tab !== FAMILY_TAB &&
          tab !== SAVED_TAB &&
          stale.length > 0 && (
          <div className="warning">
            有 {stale.length} 天为超过 2 小时的历史报价，请刷新后再兑换。
          </div>
        )}
        {tab !== MAP_TAB && tab !== FAMILY_TAB && tab !== SAVED_TAB && err && (
          <div className="warning" role="alert">
            {err}
            <button
              onClick={() => fetchDay(failed.at(-1) || date, true)}
              disabled={!!busy}
            >
              重试
            </button>
          </div>
        )}
        {tab === MAP_TAB && (
          <section className="panel mapSection">
            <div className="mapSectionHead">
              <div>
                <h2>{city} IHG 酒店分布</h2>
                <p>
                  {mapMode === 'range'
                    ? `${shortDate(mapStart)}至${shortDate(mapEnd)}，每天都有积分报价的酒店显示平均积分`
                    : `${shortDate(mapStart)}入住 1 晚的积分价格`}
                  {' · 共 '}
                  {mapRows.length || directory.length} 家酒店
                </p>
              </div>
              {mapError && (
                <div className="mapError" role="alert">
                  所选日期的官网积分价格暂未完整取得，请重试或查看下方酒店列表。
                </div>
              )}
            </div>
            <div className="mapLayout">
              <MapView
                city={city}
                hotels={mapHotels}
                selectedId={selectedMapHotel?.id}
                favoriteIds={cityFavorites}
                onSelect={showHotelIntro}
                onContinue={() => {
                  setHotel(selectedMapHotel)
                  setDate(mapStart)
                  switchTab(CALENDAR_TAB)
                }}
              />
              <section className="mapHotelList">
                <div className="mapListHead">
                  <div>
                    <h3>
                      {mapMode === 'range' ? '时间段平均积分' : '单日积分价格'}
                    </h3>
                    <p className="sub">
                      {mapMode === 'range'
                        ? '区间内只要有一天没有积分报价，就显示 —'
                        : '点击酒店查看官网介绍与按月积分'}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={
                      'mapSortButton' +
                      (mapSortDescending ? ' descending' : '')
                    }
                    aria-pressed={mapSortDescending}
                    title={`按积分${mapSortDescending ? '降序' : '升序'}排列`}
                    onClick={() =>
                      setMapSortDescending((current) => !current)
                    }
                  >
                    <ArrowDownUp size={14} />
                    积分排序
                    <em>{mapSortDescending ? '↓' : '↑'}</em>
                  </button>
                </div>
                <div className="mapHotelRows">
                  {mapSortedHotels.map((item) => (
                      <button
                        key={item.id}
                        className={item.id === selectedMapHotel?.id ? 'chosen' : ''}
                        onClick={() => showHotelIntro(item)}
                      >
                        <span>
                          <b>{item.name}</b>
                          <small>
                            {item.id}
                            {mapMode === 'range' && item.points
                              ? ` · ${mapDates.length} 天平均`
                              : ''}
                          </small>
                        </span>
                        <strong>
                          {mapMode === 'range'
                            ? item.points
                              ? `均值 ${fmt(item.points)}`
                              : '—'
                            : item.points
                              ? fmt(item.points)
                              : item.status === 'unavailable'
                                ? '无房'
                                : '暂无报价'}
                        </strong>
                      </button>
                    ))}
                </div>
                {!mapHotels.length && <p>正在查询官网酒店…</p>}
                {selectedMapHotel && (
                  <button
                    className="action mapListAction"
                    onClick={() => {
                      setHotel(selectedMapHotel)
                      switchTab(CALENDAR_TAB)
                    }}
                  >
                    查看 {selectedMapHotel.name} 的按月积分
                  </button>
                )}
              </section>
            </div>
          </section>
        )}
        {tab === FAMILY_TAB && (
          <FamilyHotelBoard
            city={city}
            date={date}
            favoriteIds={cityFavorites}
            onToggleFavorite={(item) => toggle(item, city)}
            onOpenCalendar={(item) => {
              chooseCity(city, { id: item.id, name: item.name })
              switchTab(CALENDAR_TAB)
            }}
          />
        )}
        {tab === CALENDAR_TAB && (
          <div className="layout">
            <section className="panel calendar">
              <div className="calhead">
                <div className="paging">
                  <button
                    className="icon"
                    aria-label="上个月"
                    disabled={month === months[0]}
                    onClick={() => changeMonth(shiftMonth(month, -1))}
                  >
                    <ChevronLeft />
                  </button>
                  <h2>{monthTitle(month)}</h2>
                  <button
                    className="icon"
                    aria-label="下个月"
                    disabled={month === months.at(-1)}
                    onClick={() => changeMonth(shiftMonth(month, 1))}
                  >
                    <ChevronRight />
                  </button>
                </div>
                <div className="legend">
                  <span>
                    <i />
                    最低
                  </span>
                  <span>
                    <i />
                    低分
                  </span>
                  <span>
                    <i />
                    常规
                  </span>
                  <span>
                    <i />
                    无房
                  </span>
                  <span>
                    <i className="specialPill holiday">休</i>
                    节假日
                  </span>
                  <span>
                    <i className="specialPill workday">班</i>
                    调休上班
                  </span>
                </div>
              </div>
              <div className="week">
                {[...'一二三四五六日'].map((w) => (
                  <div key={w}>周{w}</div>
                ))}
              </div>
              <div className="days">
                {Array.from({ length: weekday(days[0]) }, (_, i) => (
                  <div key={i} />
                ))}
                {days.map((d) => {
                  const disabled = d < now || d > limit,
                    p = get(d)?.points,
                    dim = weekend && ![4, 5].includes(weekday(d))
                  const special = chinaSpecialDays[d]
                  const lunar = lunarDate(d)
                  const lowest = p && p === min && !dim
                  const state = disabled
                    ? 'disabled'
                    : lowest
                      ? 'best'
                      : p && p <= low && !dim
                        ? 'low'
                        : p
                          ? 'normal'
                          : get(d)?.status === 'unavailable'
                            ? 'none'
                            : 'empty'
                  return (
                    <button
                      key={d}
                      aria-label={
                        label(d) +
                        ' 农历' +
                        lunar.text +
                        (special ? ' ' + special.label : '') +
                        ' ' +
                        (disabled ? '不可选' : p ? fmt(p) + ' 积分' : status(d))
                      }
                      title={[lunar.text, special?.label]
                        .filter(Boolean)
                        .join(' · ')}
                      aria-pressed={d === date}
                      disabled={disabled}
                      onClick={() => chooseDate(d)}
                      className={
                        'day ' +
                        state +
                        (d === date ? ' selected' : '') +
                        (dim ? ' dim' : '') +
                        (special ? ' ' + special.type : '')
                      }
                    >
                      <span className="dayHead">
                        <span>{+d.slice(-2)}</span>
                        {special && (
                          <i className={`specialPill ${special.type}`}>
                            {special.tag}
                          </i>
                        )}
                      </span>
                      <small className="lunarDay">{lunar.text}</small>
                      {lowest && <em>最低</em>}
                      {!disabled &&
                        (busy === d ? (
                          <LoaderCircle className="spin" size={16} />
                        ) : p ? (
                          <b>{fmt(p)}</b>
                        ) : (
                          <small>
                            {status(d) === '无积分房' ? '无房' : status(d)}
                          </small>
                        ))}
                    </button>
                  )
                })}
              </div>
              <div className="calfoot">
                <span aria-live="polite">
                  {busy ? <LoaderCircle className="spin" /> : <Clock3 />}
                  {busy ? '正在查询 ' + shortDate(busy) + ' · ' : ''}已查 {done}
                  /{valid.length} 天
                </span>
                <label>
                  <input
                    type="checkbox"
                    checked={weekend}
                    onChange={(e) => setWeekend(e.target.checked)}
                  />
                  仅突出周五、周六
                </label>
              </div>
              {done < valid.length && !busy && (
                <div className="hint">
                  点击日期查单晚，或点击「{actionTitle}」逐日补齐积分。
                </div>
              )}
            </section>
            <aside>
              <section className="panel stay" ref={detail}>
                <div className="staytitle">
                  <h2>{hotel?.name || city + ' · 选择酒店'}</h2>
                  {hotel && favorite(hotel)}
                </div>
                <div className="location">
                  <MapPin />
                  {city}及周边<span>·</span>
                  {hotel?.id || '待选择'}
                </div>
                <div className="staydates">
                  <CalendarDays />
                  {label(date)} <ArrowRight /> {label(addDays(date, 1))}
                  <small>1 晚</small>
                </div>
                <div className="lunarStayLine">
                  <span
                    className={
                      dateSpecial?.type === 'holiday' ? 'holiday-lunar' : ''
                    }
                  >
                    入住 · 农历{dateLunar.text}
                  </span>
                  <span
                    className={
                      chinaSpecialDays[addDays(date, 1)]?.type === 'holiday'
                        ? 'holiday-lunar'
                        : ''
                    }
                  >
                    离店 · 农历{nextDateLunar.text}
                  </span>
                </div>
                {dateSpecial && (
                  <div className={'dayNotice ' + dateSpecial.type}>
                    <i className={'specialPill ' + dateSpecial.type}>
                      {dateSpecial.tag}
                    </i>
                    <span>{dateSpecial.label}</span>
                  </div>
                )}
                <div className="priceline">
                  {point ? (
                    <>
                      <strong>{fmt(point)}</strong> 积分 / 晚
                      {point === min && ranked.includes(date) && (
                        <em>
                          {weekend
                            ? '周末最低'
                            : complete
                              ? '本月最低'
                              : '已查最低'}
                        </em>
                      )}
                    </>
                  ) : (
                    <b>{busy === date ? '正在查询…' : status(date)}</b>
                  )}
                </div>
                <div className="cost">
                  <span>现金参考价</span>
                  {cashBusy ? (
                    '查询中…'
                  ) : cash ? (
                    cashText(cash)
                  ) : (
                    <button
                      disabled={!!busy}
                      onClick={() => getCash(date, true)}
                    >
                      {cashError ? '重试' : '查询现金价'}
                    </button>
                  )}
                </div>
                <div className="cost">
                  <span>每万分价值</span>
                  {value(cash, point)
                    ? '≈ ' + cashText({ ...cash, cash: value(cash, point) })
                    : '—'}
                </div>
                <Out city={city} date={date} hotel={hotel}>
                  {point ? '去 IHG 官网兑换' : '去 IHG 官网查看'}
                </Out>
                <div className="stamp">
                  {offer && (
                    <button
                      className="reload"
                      disabled={!!busy || cashBusy}
                      onClick={() => {
                        fetchDay(date, true)
                        getCash(date, true)
                      }}
                      title="刷新当天价格"
                      aria-label="刷新当天价格"
                    >
                      <RefreshCw size={13} />
                    </button>
                  )}
                  {offer ? '更新于 ' + time(offer.at) + ' · ' : ''}
                  以官网实际房态和价格为准
                </div>
              </section>
              <section className="panel deals">
                <h3>
                  <TrendingDown />
                  {weekend ? '周末' : '本月'}低分推荐
                </h3>
                {ranked.slice(0, 3).map((d, i) => (
                  <button key={d} onClick={() => chooseDate(d)}>
                    <span>{i + 1}</span>
                    {label(d)}
                    <b>{fmt(get(d).points)} 分</b>
                    <ChevronRight />
                  </button>
                ))}
                {!ranked.length && <p>已查日期暂无可用积分报价</p>}
              </section>
            </aside>
          </div>
        )}
        {tab === COMPARE_TAB && (
          <section className="panel comparison">
            <div className="comphead">
              <h2>
                {city}及周边 <small>{rows.length} 家酒店</small>
              </h2>
              <label className="filter">
                <Search size={16} />
                <input
                  placeholder="筛选酒店"
                  value={compareFilter}
                  onChange={(e) => setCompareFilter(e.target.value)}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={available}
                  onChange={(e) => setAvailable(e.target.checked)}
                />
                仅看有房
              </label>
              <label className="sort">
                <ArrowDownUp size={15} />
                <select value={sort} onChange={(e) => setSort(e.target.value)}>
                  <option>积分从低到高</option>
                  {currencies.size <= 1 && (
                    <>
                      <option>兑换价值优先</option>
                      <option>现金从低到高</option>
                    </>
                  )}
                </select>
              </label>
            </div>
            <div className="sub">
              {label(date)}入住 · 1 晚 · 1 间 · 2 位成人{' '}
              {offer ? ' · ' + time(offer.at) + ' 更新' : ''}
              {cashBusy ? (
                ' · 正在查询现金参考价…'
              ) : cashError ? (
                <button onClick={() => getCash(date, true)}>重试现金价</button>
              ) : (
                ''
              )}
              {offer?.count > rows.length &&
                ' · 当前仅显示已加载的酒店，官网共 ' + offer.count + ' 家'}
            </div>
            <div className="row tablehead">
              <span>酒店</span>
              <span>积分 / 晚</span>
              <span>现金价 / 晚</span>
              <span>每万分价值</span>
              <span>操作</span>
            </div>
            {list.map((h) => (
              <div className="row" key={h.id}>
                <div>
                  {favorite(h)}
                  <button
                    className="hotelLink"
                    onClick={() => {
                      setHotel(h)
                      switchTab(CALENDAR_TAB)
                    }}
                  >
                    {h.name}
                    <small>{h.id} · 查看低分日历</small>
                  </button>
                </div>
                <div>
                  <small>积分 / 晚</small>
                  {h.points ? (
                    <b>{fmt(h.points)}</b>
                  ) : h.status === 'unavailable' ? (
                    '无积分房'
                  ) : (
                    '暂无报价'
                  )}
                </div>
                <div>
                  <small>现金价 / 晚</small>
                  {cashText(money.get(h.id))}
                </div>
                <div>
                  <small>每万分价值</small>
                  {score(h)
                    ? cashText({ ...money.get(h.id), cash: score(h) })
                    : '—'}
                </div>
                <Out city={city} date={date} hotel={h} kind="out">
                  官网查看
                </Out>
              </div>
            ))}
            {!list.length && (
              <p>
                {busy
                  ? '正在查找酒店…'
                  : '暂无匹配酒店，请调整条件或重新查询。'}
              </p>
            )}
            <div className="sub">
              现金价和积分价按官网各自起价计算，房型与退改规则可能不同。
              {currencies.size > 1 ? '多币种结果仅按积分排序。' : ''}
            </div>
          </section>
        )}
        {tab === SAVED_TAB && (
          <section className="panel saved">
            <h2>
              收藏的酒店 <small>{favs.length} 家</small>
            </h2>
            {favs.map((h) => (
              <div key={h.id}>
                {favorite(h)}
                <button
                  className="hotelLink"
                  onClick={() => {
                    chooseCity(h.city, h)
                    switchTab(CALENDAR_TAB)
                  }}
                >
                  {h.name}
                  <small>
                    {h.city} · {h.id}
                  </small>
                </button>
                <button
                  className="out"
                  onClick={() => {
                    chooseCity(h.city, h)
                    switchTab(CALENDAR_TAB)
                  }}
                >
                  低分日历 <ChevronRight />
                </button>
              </div>
            ))}
            {!favs.length && (
              <div className="blank">
                <Heart size={32} />
                <h3>还没有收藏酒店</h3>
                <p>点击酒店旁的爱心，下次可以从这里直接查看日历。</p>
                <button className="action" onClick={() => switchTab(CALENDAR_TAB)}>
                  查看低分日历
                </button>
              </div>
            )}
          </section>
        )}
        <footer>
          个人查询工具 · 数据来自 IHG 中国官网 · 1 间房，2 位成人，入住 1 晚
        </footer>
      </main>
      <HotelIntroModal
        state={hotelIntro}
        city={city}
        date={date}
        onClose={() => {
          introTask.current++
          setHotelIntro(null)
        }}
        onRetry={() => showHotelIntro(hotelIntro?.hotel)}
      />
      {info && (
        <div className="shade" onClick={() => showInfo(false)}>
          <section
            role="dialog"
            aria-modal="true"
            aria-label={info === 'phone' ? '手机查看' : '查询说明'}
            className="panel modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="icon"
              aria-label="关闭"
              onClick={() => showInfo(false)}
            >
              <X />
            </button>
            {info === 'phone' ? (
              <div className="qr">
                <h2>手机查看</h2>
                <p>
                  手机和 Mac 连到同一可信网络，扫码打开当前查询。
                  <br />
                  请保持 Mac 开机并运行本工具。
                </p>
                {phone === null ? (
                  <p>正在生成二维码…</p>
                ) : phone.length ? (
                  phone.map(({ base, qr }) => (
                    <div key={base}>
                      <img
                        width="224"
                        height="224"
                        src={qr}
                        alt="手机查看二维码"
                      />
                      <div>{base}</div>
                    </div>
                  ))
                ) : (
                  <p>
                    未发现可用地址，请连接局域网后使用「启动洲游」重新启动。
                  </p>
                )}
              </div>
            ) : (
              <>
                <h2>查询说明</h2>
                <h3>怎么查低分日？</h3>
                <p>
                  选择目的地与酒店，点击「查询整月」。系统按天查询 IHG
                  中国官网，首次查询通常需要十几秒。可暂停后继续。相同目的地和日期的结果缓存
                  2 小时。过期报价最多展示 7 天并标注提醒，刷新整月可重新查询。
                </p>
                <h3>节假日怎么标？</h3>
                <p>
                  日历依据国务院办公厅 2027
                  年节假日安排，将放假日期标为「休」，将调休上班日标为「班」。节假日数据随版本内置，后续年份需等待官方通知发布后更新。
                </p>
                <h3>颜色与价格</h3>
                <p>
                  深绿代表已查可兑换日期中的最低积分，浅绿代表其余较低的约三分之一。周末按周五和周六入住筛选。无房指官网提示奖励住宿不可用，暂无报价代表未取得该酒店的积分价格。
                </p>
                <h3>兑换价值怎么算？</h3>
                <p>
                  每万分价值 = 现金参考价 ÷ 积分 ×
                  10,000，按原币种显示。两种报价的房型、税费与退改条款可能不同。查询为未登录状态，优惠资格、积分和最终可订情况请在官网确认。
                </p>
                <p>
                  本工具与 IHG
                  无隶属关系，不收集账号或密码。收藏仅保存在此浏览器，报价缓存在运行服务的电脑上。日期与更新时间使用北京时间。
                </p>
              </>
            )}
          </section>
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')).render(<App />)
