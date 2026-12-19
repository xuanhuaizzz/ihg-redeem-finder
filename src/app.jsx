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
} from './shared'
import './style.css'

const now = today(),
  limit = addDays(now, 349),
  firstMonth = now.slice(0, 7)
const months = Array.from({ length: 13 }, (_, i) =>
  shiftMonth(firstMonth, i),
).filter((m) => m <= limit.slice(0, 7))
const firstHotel = { id: 'SYXHA', name: '三亚半山半岛洲际度假酒店' }
const tabs = ['低分日历', '同城比价', '我的收藏']
const SCAN_WORKERS = 3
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
function App() {
  const [tab, setTab] = useState(linkParams.get('mode') === '1' ? 1 : 0),
    [city, setCity] = useState(initialCity),
    [date, setDate] = useState(initialDate)
  const requestedHotel = useRef(linkParams.get('hotel'))
  const [phone, setPhone] = useState(null)
  async function showPhone() {
    showInfo('phone')
    const query = new URLSearchParams({ city, date, mode: tab === 1 ? 1 : 0 })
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
  const [compareFilter, setCompareFilter] = useState('')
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
    [cashError, setCashError] = useState(false)
  const gen = useRef(0),
    scan = useRef(0),
    cashGen = useRef(0),
    busyDates = useRef(new Set()),
    bar = useRef(null),
    detail = useRef(null)
  const month = date.slice(0, 7),
    days = datesOf(month),
    valid = days.filter((d) => d >= now && d <= limit)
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
      for (const { id, name } of entry.rows) byId.set(id, { id, name })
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
  }, [city, month])
  useEffect(() => {
    ++cashGen.current
    setCashBusy(false)
    setCashError(false)
  }, [date, city, tab])
  useEffect(() => {
    if (
      tab !== 2 &&
      !entries[date] &&
      Object.keys(entries).length &&
      !busyDates.current.has(date) &&
      !failed.includes(date)
    )
      fetchDay(date)
  }, [date, city, tab, busy, running, entries, failed])
  useEffect(() => {
    if (
      tab !== 2 &&
      offer &&
      (tab === 1 || point) &&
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
    if (tab === 1) {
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
    setTab(t)
    setOpen('')
    fail('')
  }
  function chooseCity(c, h) {
    if (c !== city) {
      requestedHotel.current = null
      setCompareFilter('')
      setSort('积分从低到高')
      setCity(c)
      setDirectory(h ? [h] : [])
      setEntries({})
      setRates({})
      setHotel(h || null)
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
    if (tab === 0 && window.innerWidth <= 820)
      requestAnimationFrame(() =>
        detail.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
        }),
      )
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
    tab === 1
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
          <h1>{['积分房低分日历', '同城积分房比价', '我的收藏'][tab]}</h1>
        </div>
      </section>
      <main className="wrap">
        {tab !== 2 && (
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
            {!tab && (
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
            {tab === 0 ? (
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
            ) : (
              <label className="datePick">
                <CalendarDays size={21} />
                <span>
                  <small>入住日期 · 1 晚</small>
                  <b>
                    {monthTitle(date)}
                    {+date.slice(-2)}日
                  </b>
                  <input
                    type="date"
                    aria-label="入住日期"
                    onClick={(e) => e.currentTarget.showPicker?.()}
                    min={now}
                    max={limit}
                    value={date}
                    onChange={(e) => {
                      if (e.target.validity.valid && e.target.value)
                        chooseDate(e.target.value)
                    }}
                  />
                </span>
              </label>
            )}
            <button
              className="search action"
              onClick={query}
              disabled={!!busy && !running}
            >
              {running ? (
                <Pause />
              ) : busy ? (
                <LoaderCircle className="spin" />
              ) : done === valid.length && !tab ? (
                <RefreshCw />
              ) : (
                <Search />
              )}
              {busy && !running ? '查询中' : actionTitle}
            </button>
          </div>
        )}
        {tab !== 2 && stale.length > 0 && (
          <div className="warning">
            有 {stale.length} 天为超过 2 小时的历史报价，请刷新后再兑换。
          </div>
        )}
        {tab !== 2 && err && (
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
        {tab === 0 && (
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
                        (special ? ' ' + special.label : '') +
                        ' ' +
                        (disabled ? '不可选' : p ? fmt(p) + ' 积分' : status(d))
                      }
                      title={special?.label}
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
        {tab === 1 && (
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
                      switchTab(0)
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
        {tab === 2 && (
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
                    switchTab(0)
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
                    switchTab(0)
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
                <button className="action" onClick={() => switchTab(0)}>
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
