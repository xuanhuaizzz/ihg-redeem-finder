import test from 'node:test'
import assert from 'node:assert/strict'
import {
  familyCityView,
  familyHotelEntry,
  familyHotelsData,
} from '../src/family-hotels.js'
import { cities } from '../src/shared.js'

test('亲子酒店数据只使用 2025–2026 年的公开笔记来源', () => {
  assert.deepEqual(familyHotelsData.rule.years, [2025, 2026])
  const noteIds = new Set()
  for (const saved of Object.values(familyHotelsData.cities)) {
    assert.ok(cities[saved.city], `未知城市 ${saved.city}`)
    assert.ok(saved.target >= 3 && saved.target <= 5)
    assert.ok(saved.hotels.length <= saved.target)
    for (const hotel of saved.hotels) {
      assert.match(hotel.id, /^[A-Z0-9]{5}$/)
      assert.ok(hotel.name.length > 4)
      assert.ok(hotel.notes.length > 0)
      assert.equal(hotel.noteCount, hotel.notes.length)
      assert.ok(hotel.highlights.length > 0 || hotel.cautions.length > 0)
      for (const note of hotel.notes) {
        assert.ok(note.title && note.author)
        assert.match(note.date, /^202[56]-\d{2}-\d{2}$/)
        assert.ok(!noteIds.has(note.id), '同一笔记不应重复登记')
        noteIds.add(note.id)
        const url = new URL(note.url)
        assert.equal(url.protocol, 'https:')
        assert.equal(url.hostname, 'www.xiaohongshu.com')
        assert.equal(url.pathname, `/explore/${note.id}`)
        assert.equal(url.search, '')
        assert.ok(note.highlights.length || note.cautions.length)
      }
    }
  }
})

test('亲子酒店覆盖 IHG 全部品牌，而不是只保留洲际', () => {
  const brands = new Set(
    Object.values(familyHotelsData.cities).flatMap((saved) =>
      saved.hotels.map((hotel) => hotel.brand),
    ),
  )
  for (const brand of ['洲际', '皇冠假日', '假日酒店', '英迪格', '华邑', 'voco'])
    assert.ok(brands.has(brand), `缺少 ${brand} 样本`)
  assert.ok(brands.size >= 7)
})

test('城市视图区分完整、部分、无结果和待核验状态', () => {
  const beijing = familyCityView('北京')
  assert.equal(beijing.status, 'complete')
  assert.equal(beijing.hotels.length, beijing.target)
  const shanghai = familyCityView('上海')
  assert.equal(shanghai.status, 'partial')
  assert.ok(shanghai.hotels.length > 0)
  const haikou = familyCityView('海口')
  assert.equal(haikou.status, 'insufficient')
  assert.deepEqual(haikou.hotels, [])
  const pending = familyCityView('未核验测试城')
  assert.equal(pending.status, 'pending')
  assert.deepEqual(pending.hotels, [])
})

test('酒店代码可定位到城市中的亲子酒店条目', () => {
  const hotel = familyHotelEntry('北京', 'PEGZG')
  assert.ok(hotel)
  assert.equal(hotel.name, '北京中关村皇冠假日酒店')
  assert.equal(familyHotelEntry('北京', 'NOTFOUND'), undefined)
})
