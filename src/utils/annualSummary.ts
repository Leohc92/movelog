import polyline from '@mapbox/polyline'
import type { Activity } from '../types.ts'
import { WORKOUT_TYPES } from '../types.ts'
import { getCountryCodes, getVisitedCountries } from './countryStats.ts'
import { chinaCities } from '../static/city.ts'

export type SportCategory = 'Run' | 'Hike' | 'Ride' | 'Swim' | 'Gym'

export type TimeSlotKey = 'earlyMorning' | 'morning' | 'afternoon' | 'evening' | 'night'

export type PersonaKey =
  | 'alpine_expedition'
  | 'trail_explorer'
  | 'distance_crusher'
  | 'night_runner'
  | 'dawn_chaser'
  | 'all_rounder'

export type MomentBadgeKey =
  | 'peak_expedition'
  | 'longest_distance'
  | 'highest_elevation'
  | 'new_year_opener'
  | 'longest_run'
  | 'fastest_run'
  | 'longest_ride'
  | 'longest_hike'
  | 'year_finale'

export interface AnnualTotals {
  count: number
  distanceKm: number
  durationSeconds: number
  durationHours: number
  elevationGainM: number
  everestMultiple: number
  activeDays: number
  longestStreakDays: number
  avgHeartRate: number | null
  maxAvgHeartRate: number | null
  goalPercent: number | null
}

export interface AnnualComparison {
  prevYear: number
  prevDistanceKm: number
  prevDurationHours: number
  prevElevationGainM: number
  prevCount: number
  distancePct: number | null
  durationPct: number | null
  elevationPct: number | null
  countDiff: number
}

export interface MonthlyBucket {
  month: number // 1..12
  count: number
  distanceKm: number
  elevationGainM: number
  durationHours: number
  Run: number
  Hike: number
  Ride: number
  Swim: number
  Gym: number
}

export interface SportBreakdownItem {
  category: SportCategory
  count: number
  distanceKm: number
  durationHours: number
  elevationGainM: number
  distanceShare: number
  countShare: number
}

export interface TimeSlotStat {
  key: TimeSlotKey
  count: number
  share: number
}

export interface HrZoneStat {
  key: '<130' | '130-149' | '150-164' | '>=165'
  count: number
  share: number
}

export interface AnnualHabits {
  timeSlots: TimeSlotStat[]
  dominantSlot: TimeSlotKey
  weekdayCount: number
  weekendCount: number
  weekendShare: number
  hrZones: HrZoneStat[]
  personaKey: PersonaKey
}

export interface HighlightMoment {
  activity: Activity
  badge: MomentBadgeKey
  distanceKm: number
  elevationGainM: number
  durationSeconds: number
  paceSecPerKm: number | null
}

export interface CountryFootprint {
  code: string
  flag: string
  count: number
  distanceKm: number
}

export interface ProvinceFootprint {
  name: string
  count: number
  distanceKm: number
}

export interface AnnualFootprints {
  countries: CountryFootprint[]
  provinces: ProvinceFootprint[]
  tracks: Activity[]
  heroTrack: Activity | null
}

export interface SanlinLandmarkStat {
  runs: number
  laps: number
  exactLaps: number
  distanceKm: number
  samplePolyline: string | null
}

export interface ShuangziLandmarkStat {
  runs: number
  summits: number
  distanceKm: number
  elevationGainM: number
  samplePolyline: string | null
  supplementalRuns: number
}

export interface SupplementalLandmarks {
  shuangzi?: {
    runs: number
    summits: number
    distanceKm: number
    elevationGainM: number
  }
}

const SHUANGZI_SUPPLEMENTAL_BY_YEAR: Record<
  number,
  { runs: number; summits: number; distanceKm: number; elevationGainM: number }
> = {
  // Non-COROS Strava sessions verified via GPX (2026-02-01: +11, 2026-05-10: +1) without adding tracks to activities.json
  2026: { runs: 2, summits: 12, distanceKm: 33.3, elevationGainM: 750 },
}

export function getSupplementalLandmarks(year: number): SupplementalLandmarks | undefined {
  const shuangzi = SHUANGZI_SUPPLEMENTAL_BY_YEAR[year]
  return shuangzi ? { shuangzi } : undefined
}

const ACTIVITY_DISPLAY_TITLES: Record<number, { zh: string; en: string }> = {
  1784532066: { zh: 'TMB 环勃朗峰', en: 'Tour du Mont Blanc' },
  1767248649: { zh: '香港凤凰径全径', en: 'Lantau Trail' },
  1773440254: { zh: '越野东海 50K', en: 'Donghai Trail 50K' },
  1774659608: { zh: '徽州古城越野 50K', en: 'Huizhou Trail 50K' },
  1794012002: { zh: '宜兴阳羡竹海 50K', en: 'Yixing Bamboo 50K' },
  1781771491: { zh: '五台山大朝台', en: 'Mt. Wutai Loop' },
  1775950098: { zh: '湖州半马', en: 'Huzhou Half' },
  1785399175: { zh: '采尔马特徒步', en: 'Zermatt Hike' },
  1785561565: { zh: '日内瓦湖晨跑', en: 'Lake Geneva Run' },
  1793490386: { zh: '常州西太湖半马', en: 'Changzhou Half' },
}

const GENERIC_ACTIVITY_LABELS = new Set([
  '徒步',
  '跑步',
  '户外跑步',
  '越野跑',
  '骑行',
  '室内跑步',
  'None',
])

export function getActivityDisplayTitle(
  activity: Pick<Activity, 'run_id' | 'name' | 'location_country' | 'type'>,
  locale: 'zh' | 'en',
): string {
  const mapped = ACTIVITY_DISPLAY_TITLES[activity.run_id]
  if (mapped) return mapped[locale]
  const name = activity.name?.trim()
  if (name && !GENERIC_ACTIVITY_LABELS.has(name)) return name
  const loc = activity.location_country?.trim()
  if (loc && !GENERIC_ACTIVITY_LABELS.has(loc)) return loc
  return name || activity.type
}

const CURATED_POSTER_IDS_BY_YEAR: Record<number, number[]> = {
  // Replace the GPS-gapped Wutai track with the clean, complete Huzhou Half loop
  2026: [1784532066, 1767248649, 1773440254, 1774659608, 1794012002, 1775950098],
}

export function selectPosterTracks(tracks: Activity[], year: number, limit = 6): Activity[] {
  const curatedIds = CURATED_POSTER_IDS_BY_YEAR[year]
  if (!curatedIds || curatedIds.length === 0) return tracks.slice(0, limit)
  const byId = new Map(tracks.map((t) => [t.run_id, t]))
  const selected: Activity[] = []
  const used = new Set<number>()
  for (const id of curatedIds) {
    const match = byId.get(id)
    if (match && !used.has(id) && selected.length < limit) {
      selected.push(match)
      used.add(id)
    }
  }
  for (const track of tracks) {
    if (selected.length >= limit) break
    if (!used.has(track.run_id)) {
      selected.push(track)
      used.add(track.run_id)
    }
  }
  return selected
}

export interface AnnualLandmarks {
  sanlin: SanlinLandmarkStat
  shuangzi: ShuangziLandmarkStat
}

export interface AnnualSummary {
  year: number
  hasData: boolean
  dateRange: { start: string; end: string } | null
  activities: Activity[]
  totals: AnnualTotals
  comparison: AnnualComparison | null
  monthly: MonthlyBucket[]
  peakDistanceMonth: MonthlyBucket | null
  peakCountMonth: MonthlyBucket | null
  sportBreakdown: SportBreakdownItem[]
  habits: AnnualHabits
  highlights: {
    topMoments: HighlightMoment[]
  }
  footprints: AnnualFootprints
  landmarks: AnnualLandmarks
}

const EVEREST_HEIGHT_M = 8848.86
const SPORT_ORDER: SportCategory[] = ['Run', 'Hike', 'Ride', 'Swim', 'Gym']

const SANLIN_BOUNDS = {
  minLat: 31.182,
  maxLat: 31.185,
  minLng: 121.5015,
  maxLng: 121.504,
}
const SHUANGZI_EAST_PEAK = {
  lat: 31.17925,
  lng: 121.47625,
  enterRadiusM: 35,
  exitRadiusM: 100,
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6_371_000
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

function countPointVisits(
  pts: [number, number][],
  targetLat: number,
  targetLng: number,
  enterR: number,
  exitR: number,
): number {
  let inside = false
  let count = 0
  for (let i = 0; i < pts.length; i++) {
    const d = haversineMeters(pts[i][0], pts[i][1], targetLat, targetLng)
    if (!inside && d <= enterR) {
      inside = true
      count += 1
    } else if (inside && d >= exitR) {
      inside = false
    }
  }
  return count
}

function computeLandmarks(
  yearActivities: Activity[],
  supplemental?: SupplementalLandmarks,
): AnnualLandmarks {
  let sanlinRuns = 0
  let sanlinRawLaps = 0
  let sanlinDistMeters = 0
  let sanlinSamplePoly: string | null = null
  let sanlinMaxDist = -1

  let shuangziRuns = 0
  let shuangziSummits = 0
  let shuangziDistMeters = 0
  let shuangziElev = 0
  let shuangziSamplePoly: string | null = null
  let shuangziMaxDist = -1

  for (const act of yearActivities) {
    if (!act.summary_polyline || act.summary_polyline.length <= 20) continue
    const codes = getCountryCodes(act)
    if (codes.length > 0 && !codes.includes('CN')) continue
    const province = extractChinaProvince(act.location_country)
    if (province !== null && province !== '上海市') continue

    let pts: [number, number][]
    try {
      pts = polyline.decode(act.summary_polyline)
    } catch {
      continue
    }
    if (pts.length < 10) continue

    const distM = Number.isFinite(act.distance) ? act.distance : 0

    // Sanlin Sports Center field loop detection
    const inBox = pts.filter(
      ([lat, lng]) =>
        lat >= SANLIN_BOUNDS.minLat &&
        lat <= SANLIN_BOUNDS.maxLat &&
        lng >= SANLIN_BOUNDS.minLng &&
        lng <= SANLIN_BOUNDS.maxLng,
    )
    if (inBox.length >= 10 && inBox.length / pts.length > 0.5) {
      const cLat = inBox.reduce((s, p) => s + p[0], 0) / inBox.length
      const cLng = inBox.reduce((s, p) => s + p[1], 0) / inBox.length
      const cosLat = Math.cos((cLat * Math.PI) / 180)
      let totalAngle = 0
      for (let i = 1; i < inBox.length; i++) {
        const a1 = Math.atan2(inBox[i - 1][0] - cLat, (inBox[i - 1][1] - cLng) * cosLat)
        const a2 = Math.atan2(inBox[i][0] - cLat, (inBox[i][1] - cLng) * cosLat)
        let da = a2 - a1
        while (da > Math.PI) da -= 2 * Math.PI
        while (da < -Math.PI) da += 2 * Math.PI
        totalAngle += da
      }
      const laps = Math.abs(totalAngle) / (2 * Math.PI)
      if (laps > 0) {
        sanlinRuns += 1
        sanlinRawLaps += laps
        sanlinDistMeters += distM
        if (distM > sanlinMaxDist) {
          sanlinMaxDist = distM
          sanlinSamplePoly = act.summary_polyline
        }
      }
    }

    // Shuangzi Hill 48m East Peak summit detection (hysteresis)
    const visits = countPointVisits(
      pts,
      SHUANGZI_EAST_PEAK.lat,
      SHUANGZI_EAST_PEAK.lng,
      SHUANGZI_EAST_PEAK.enterRadiusM,
      SHUANGZI_EAST_PEAK.exitRadiusM,
    )
    if (visits > 0) {
      shuangziRuns += 1
      shuangziSummits += visits
      shuangziDistMeters += distM
      if (act.elevation_gain && Number.isFinite(act.elevation_gain)) {
        shuangziElev += act.elevation_gain
      }
      if (distM > shuangziMaxDist) {
        shuangziMaxDist = distM
        shuangziSamplePoly = act.summary_polyline
      }
    }
  }

  return {
    sanlin: {
      runs: sanlinRuns,
      laps: Math.round(sanlinRawLaps),
      exactLaps: round1(sanlinRawLaps),
      distanceKm: round1(sanlinDistMeters / 1000),
      samplePolyline: sanlinSamplePoly,
    },
    shuangzi: {
      runs: shuangziRuns + (supplemental?.shuangzi?.runs ?? 0),
      summits: shuangziSummits + (supplemental?.shuangzi?.summits ?? 0),
      distanceKm: round1(shuangziDistMeters / 1000 + (supplemental?.shuangzi?.distanceKm ?? 0)),
      elevationGainM: Math.round(shuangziElev + (supplemental?.shuangzi?.elevationGainM ?? 0)),
      samplePolyline: shuangziSamplePoly,
      supplementalRuns: supplemental?.shuangzi?.runs ?? 0,
    },
  }
}

const FULL_PROVINCE_PATTERNS = [
  '北京市', '天津市', '上海市', '重庆市',
  '河北省', '山西省', '辽宁省', '吉林省', '黑龙江省',
  '江苏省', '浙江省', '安徽省', '福建省', '江西省', '山东省',
  '河南省', '湖北省', '湖南省', '广东省', '海南省',
  '四川省', '贵州省', '云南省', '陕西省', '甘肃省', '青海省',
  '内蒙古自治区', '广西壮族自治区', '西藏自治区', '宁夏回族自治区', '新疆维吾尔自治区',
  '香港特别行政区', '澳门特别行政区', '台湾省',
]

const FUZZY_PROVINCES: [string, string][] = [
  ['上海', '上海市'], ['北京', '北京市'], ['天津', '天津市'], ['重庆', '重庆市'],
  ['江苏', '江苏省'], ['浙江', '浙江省'], ['广东', '广东省'], ['河南', '河南省'],
  ['四川', '四川省'], ['湖北', '湖北省'], ['湖南', '湖南省'], ['福建', '福建省'],
  ['安徽', '安徽省'], ['山东', '山东省'], ['河北', '河北省'], ['山西', '山西省'],
  ['云南', '云南省'], ['贵州', '贵州省'], ['陕西', '陕西省'], ['甘肃', '甘肃省'],
  ['辽宁', '辽宁省'], ['吉林', '吉林省'], ['黑龙江', '黑龙江省'], ['海南', '海南省'],
  ['内蒙古', '内蒙古自治区'], ['广西', '广西壮族自治区'], ['西藏', '西藏自治区'],
  ['新疆', '新疆维吾尔自治区'], ['宁夏', '宁夏回族自治区'],
  ['香港', '香港特别行政区'], ['澳门', '澳门特别行政区'], ['台湾', '台湾省'],
]

export function parseMovingTimeSeconds(time: string | null | undefined): number {
  if (!time) return 0
  const parts = time.split(':').map((p) => Number(p))
  if (parts.some((n) => !Number.isFinite(n))) return 0
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2]
  if (parts.length === 2) return parts[0] * 60 + parts[1]
  return parts[0] ?? 0
}

export function extractChinaProvince(loc: string | null): string | null {
  if (!loc || loc === 'None') return null
  if (loc.startsWith('{')) {
    try {
      const parsed = JSON.parse(loc.replace(/'/g, '"').replace(/None/g, 'null')) as {
        country?: string
        province?: string
      }
      if (parsed.country === '中国' && parsed.province) return parsed.province
    } catch {
      return null
    }
    return null
  }
  for (const p of FULL_PROVINCE_PATTERNS) {
    if (loc.includes(p)) return p
  }
  const city = chinaCities.find((entry) => entry.city && loc.includes(entry.name))
  if (city) {
    const province = chinaCities.find((entry) => !entry.city && entry.province === city.province)
    if (province) return province.name
  }
  for (const [key, val] of FUZZY_PROVINCES) {
    if (loc.includes(key)) return val
  }
  return null
}

export function getSportCategory(type: string): SportCategory {
  if (type === 'Run') return 'Run'
  if (type === 'Hike') return 'Hike'
  if (type === 'Ride') return 'Ride'
  if (type === 'Swim') return 'Swim'
  if ((WORKOUT_TYPES as string[]).includes(type)) return 'Gym'
  return 'Gym'
}

export function countryCodeToFlag(code: string): string {
  const upper = code.trim().toUpperCase()
  if (upper.length !== 2) return ''
  const a = upper.charCodeAt(0)
  const b = upper.charCodeAt(1)
  if (a < 65 || a > 90 || b < 65 || b > 90) return ''
  return String.fromCodePoint(0x1f1e6 + a - 65, 0x1f1e6 + b - 65)
}

function getLocalYear(dateLocal: string): number {
  const y = Number(dateLocal.slice(0, 4))
  return Number.isFinite(y) ? y : 0
}

function getLocalMonth(dateLocal: string): number {
  const m = Number(dateLocal.slice(5, 7))
  return Number.isFinite(m) && m >= 1 && m <= 12 ? m : 1
}

function getLocalDateKey(dateLocal: string): string {
  return dateLocal.slice(0, 10)
}

function getLocalHour(dateLocal: string): number {
  if (dateLocal.length < 13) return 12
  const h = Number(dateLocal.slice(11, 13))
  return Number.isFinite(h) && h >= 0 && h <= 23 ? h : 12
}

function getWeekdayFromDateKey(dateKey: string): number {
  const dt = new Date(`${dateKey}T12:00:00Z`)
  return Number.isNaN(dt.getTime()) ? 1 : dt.getUTCDay()
}

function getTimeSlot(hour: number): TimeSlotKey {
  if (hour >= 5 && hour <= 7) return 'earlyMorning'
  if (hour >= 8 && hour <= 11) return 'morning'
  if (hour >= 12 && hour <= 17) return 'afternoon'
  if (hour >= 18 && hour <= 21) return 'evening'
  return 'night'
}

function round1(val: number): number {
  return Math.round(val * 10) / 10
}

function pctChange(curr: number, prev: number): number | null {
  if (!Number.isFinite(prev) || prev <= 0) return null
  return round1(((curr - prev) / prev) * 100)
}

function computeLongestStreak(dateKeys: string[]): number {
  if (dateKeys.length === 0) return 0
  const uniqueSorted = [...new Set(dateKeys)].sort()
  let longest = 1
  let current = 1
  let prevMs = Date.parse(`${uniqueSorted[0]}T00:00:00Z`)
  for (let i = 1; i < uniqueSorted.length; i++) {
    const ms = Date.parse(`${uniqueSorted[i]}T00:00:00Z`)
    const diffDays = Math.round((ms - prevMs) / 86_400_000)
    if (diffDays === 1) {
      current += 1
      if (current > longest) longest = current
    } else if (diffDays > 1) {
      current = 1
    }
    prevMs = ms
  }
  return longest
}

function computeBasicMetrics(list: Activity[]) {
  const count = list.length
  const distanceMeters = list.reduce((s, a) => s + (Number.isFinite(a.distance) ? a.distance : 0), 0)
  const durationSeconds = list.reduce((s, a) => s + parseMovingTimeSeconds(a.moving_time), 0)
  const elevationGainM = Math.round(
    list.reduce((s, a) => s + (a.elevation_gain && Number.isFinite(a.elevation_gain) ? a.elevation_gain : 0), 0),
  )
  return {
    count,
    distanceKm: round1(distanceMeters / 1000),
    durationSeconds,
    durationHours: round1(durationSeconds / 3600),
    elevationGainM,
  }
}

function buildMoment(activity: Activity, badge: MomentBadgeKey): HighlightMoment {
  const distanceKm = round1((activity.distance || 0) / 1000)
  const elevationGainM = Math.round(activity.elevation_gain ?? 0)
  const durationSeconds = parseMovingTimeSeconds(activity.moving_time)
  const paceSecPerKm =
    activity.type === 'Run' && distanceKm > 0 && durationSeconds > 0
      ? Math.round(durationSeconds / distanceKm)
      : null
  return {
    activity,
    badge,
    distanceKm,
    elevationGainM,
    durationSeconds,
    paceSecPerKm,
  }
}

function resolvePersona(
  elevationGainM: number,
  distanceKm: number,
  countryCount: number,
  dominantSlot: TimeSlotKey,
  sportBreakdown: SportBreakdownItem[],
): PersonaKey {
  const everest = elevationGainM / EVEREST_HEIGHT_M
  if (everest >= 2.5 && countryCount >= 2) return 'alpine_expedition'
  const hikeShare = sportBreakdown.find((s) => s.category === 'Hike')?.distanceShare ?? 0
  if (everest >= 1.5 || hikeShare >= 0.4) return 'trail_explorer'
  if (distanceKm >= 1000) return 'distance_crusher'
  if (dominantSlot === 'evening' || dominantSlot === 'night') return 'night_runner'
  if (dominantSlot === 'earlyMorning') return 'dawn_chaser'
  return 'all_rounder'
}

export function computeAnnualSummary(
  allActivities: Activity[],
  year: number,
  yearlyGoalKm?: number,
  supplementalLandmarks?: SupplementalLandmarks,
): AnnualSummary {
  const yearActivities = allActivities
    .filter((a) => getLocalYear(a.start_date_local) === year)
    .sort((a, b) => a.start_date_local.localeCompare(b.start_date_local))

  const prevActivities = allActivities.filter((a) => getLocalYear(a.start_date_local) === year - 1)

  const basic = computeBasicMetrics(yearActivities)
  const dateKeys = yearActivities.map((a) => getLocalDateKey(a.start_date_local))
  const activeDays = new Set(dateKeys).size
  const longestStreakDays = computeLongestStreak(dateKeys)

  const hrValues = yearActivities
    .map((a) => a.average_heartrate)
    .filter((hr): hr is number => typeof hr === 'number' && Number.isFinite(hr) && hr > 0)
  const avgHeartRate = hrValues.length
    ? Math.round(hrValues.reduce((s, v) => s + v, 0) / hrValues.length)
    : null
  const maxAvgHeartRate = hrValues.length ? Math.round(Math.max(...hrValues)) : null

  const goalPercent =
    yearlyGoalKm && yearlyGoalKm > 0 ? round1((basic.distanceKm / yearlyGoalKm) * 100) : null

  const totals: AnnualTotals = {
    ...basic,
    everestMultiple: Math.round((basic.elevationGainM / EVEREST_HEIGHT_M) * 100) / 100,
    activeDays,
    longestStreakDays,
    avgHeartRate,
    maxAvgHeartRate,
    goalPercent,
  }

  let comparison: AnnualComparison | null = null
  if (prevActivities.length > 0) {
    const prev = computeBasicMetrics(prevActivities)
    comparison = {
      prevYear: year - 1,
      prevDistanceKm: prev.distanceKm,
      prevDurationHours: prev.durationHours,
      prevElevationGainM: prev.elevationGainM,
      prevCount: prev.count,
      distancePct: pctChange(basic.distanceKm, prev.distanceKm),
      durationPct: pctChange(basic.durationHours, prev.durationHours),
      elevationPct: pctChange(basic.elevationGainM, prev.elevationGainM),
      countDiff: basic.count - prev.count,
    }
  }

  const monthly: MonthlyBucket[] = Array.from({ length: 12 }, (_, idx) => ({
    month: idx + 1,
    count: 0,
    distanceKm: 0,
    elevationGainM: 0,
    durationHours: 0,
    Run: 0,
    Hike: 0,
    Ride: 0,
    Swim: 0,
    Gym: 0,
  }))

  const catAgg = new Map<
    SportCategory,
    { count: number; distanceMeters: number; durationSeconds: number; elevationGainM: number }
  >()
  for (const cat of SPORT_ORDER) {
    catAgg.set(cat, { count: 0, distanceMeters: 0, durationSeconds: 0, elevationGainM: 0 })
  }

  const slotOrder: TimeSlotKey[] = ['earlyMorning', 'morning', 'afternoon', 'evening', 'night']
  const slotCounts = new Map<TimeSlotKey, number>(slotOrder.map((k) => [k, 0]))
  let weekdayCount = 0
  let weekendCount = 0

  for (const act of yearActivities) {
    const mIdx = getLocalMonth(act.start_date_local) - 1
    const bucket = monthly[mIdx]
    const cat = getSportCategory(act.type)
    const distM = Number.isFinite(act.distance) ? act.distance : 0
    const distKm = distM / 1000
    const durS = parseMovingTimeSeconds(act.moving_time)
    const elev = act.elevation_gain && Number.isFinite(act.elevation_gain) ? act.elevation_gain : 0

    bucket.count += 1
    bucket.distanceKm = round1(bucket.distanceKm + distKm)
    bucket.elevationGainM = Math.round(bucket.elevationGainM + elev)
    bucket.durationHours = round1(bucket.durationHours + durS / 3600)
    bucket[cat] = round1(bucket[cat] + distKm)

    const agg = catAgg.get(cat)!
    agg.count += 1
    agg.distanceMeters += distM
    agg.durationSeconds += durS
    agg.elevationGainM += elev

    const slot = getTimeSlot(getLocalHour(act.start_date_local))
    slotCounts.set(slot, (slotCounts.get(slot) ?? 0) + 1)

    const dow = getWeekdayFromDateKey(getLocalDateKey(act.start_date_local))
    if (dow === 0 || dow === 6) weekendCount += 1
    else weekdayCount += 1
  }

  const peakDistanceMonth =
    monthly.reduce<MonthlyBucket | null>(
      (best, b) => (b.distanceKm > 0 && (!best || b.distanceKm > best.distanceKm) ? b : best),
      null,
    )
  const peakCountMonth =
    monthly.reduce<MonthlyBucket | null>(
      (best, b) => (b.count > 0 && (!best || b.count > best.count) ? b : best),
      null,
    )

  const totalDistMeters = yearActivities.reduce((s, a) => s + (Number.isFinite(a.distance) ? a.distance : 0), 0)
  const sportBreakdown: SportBreakdownItem[] = SPORT_ORDER.map((cat) => {
    const agg = catAgg.get(cat)!
    return {
      category: cat,
      count: agg.count,
      distanceKm: round1(agg.distanceMeters / 1000),
      durationHours: round1(agg.durationSeconds / 3600),
      elevationGainM: Math.round(agg.elevationGainM),
      distanceShare: totalDistMeters > 0 ? agg.distanceMeters / totalDistMeters : 0,
      countShare: yearActivities.length > 0 ? agg.count / yearActivities.length : 0,
    }
  })
    .filter((item) => item.count > 0)
    .sort((a, b) => b.distanceKm - a.distanceKm || b.count - a.count)

  const totalCount = yearActivities.length
  const timeSlots: TimeSlotStat[] = slotOrder.map((key) => {
    const count = slotCounts.get(key) ?? 0
    return { key, count, share: totalCount > 0 ? count / totalCount : 0 }
  })
  const dominantSlot =
    timeSlots.reduce<TimeSlotStat>((best, curr) => (curr.count > best.count ? curr : best), timeSlots[0]).key

  const hrZoneDefs: { key: HrZoneStat['key']; match: (hr: number) => boolean }[] = [
    { key: '<130', match: (hr) => hr < 130 },
    { key: '130-149', match: (hr) => hr >= 130 && hr < 150 },
    { key: '150-164', match: (hr) => hr >= 150 && hr < 165 },
    { key: '>=165', match: (hr) => hr >= 165 },
  ]
  const hrZones: HrZoneStat[] = hrZoneDefs.map(({ key, match }) => {
    const count = hrValues.filter(match).length
    return { key, count, share: hrValues.length > 0 ? count / hrValues.length : 0 }
  })

  // Footprints
  const visitedCodes = getVisitedCountries(yearActivities)
  const countryMap = new Map<string, { count: number; distanceMeters: number }>()
  for (const code of visitedCodes) {
    countryMap.set(code, { count: 0, distanceMeters: 0 })
  }
  const provinceMap = new Map<string, { count: number; distanceMeters: number }>()

  for (const act of yearActivities) {
    const codes = getCountryCodes(act)
    const distM = Number.isFinite(act.distance) ? act.distance : 0
    for (const code of codes) {
      const entry = countryMap.get(code) ?? { count: 0, distanceMeters: 0 }
      entry.count += 1
      entry.distanceMeters += distM
      countryMap.set(code, entry)
    }
    if (codes.includes('CN')) {
      const province = extractChinaProvince(act.location_country)
      if (province) {
        const entry = provinceMap.get(province) ?? { count: 0, distanceMeters: 0 }
        entry.count += 1
        entry.distanceMeters += distM
        provinceMap.set(province, entry)
      }
    }
  }

  const countries: CountryFootprint[] = visitedCodes
    .map((code) => {
      const entry = countryMap.get(code) ?? { count: 0, distanceMeters: 0 }
      return {
        code,
        flag: countryCodeToFlag(code),
        count: entry.count,
        distanceKm: round1(entry.distanceMeters / 1000),
      }
    })
    .sort((a, b) => b.distanceKm - a.distanceKm || b.count - a.count)

  const provinces: ProvinceFootprint[] = [...provinceMap.entries()]
    .map(([name, entry]) => ({
      name,
      count: entry.count,
      distanceKm: round1(entry.distanceMeters / 1000),
    }))
    .sort((a, b) => b.count - a.count || b.distanceKm - a.distanceKm)

  const tracks = yearActivities
    .filter((a) => Boolean(a.summary_polyline && a.summary_polyline.length > 20))
    .sort((a, b) => (b.distance || 0) - (a.distance || 0))
  const heroTrack = tracks[0] ?? null

  // Deduplicated top moments (up to 6)
  const topMoments: HighlightMoment[] = []
  const usedIds = new Set<number>()
  const pushMoment = (act: Activity | undefined, badge: MomentBadgeKey) => {
    if (!act || usedIds.has(act.run_id) || topMoments.length >= 6) return
    usedIds.add(act.run_id)
    topMoments.push(buildMoment(act, badge))
  }

  if (yearActivities.length > 0) {
    const longestDist = [...yearActivities].sort((a, b) => (b.distance || 0) - (a.distance || 0))[0]
    const highestElev = [...yearActivities]
      .filter((a) => (a.elevation_gain ?? 0) > 0)
      .sort((a, b) => (b.elevation_gain ?? 0) - (a.elevation_gain ?? 0))[0]

    if (longestDist && highestElev && longestDist.run_id === highestElev.run_id) {
      pushMoment(longestDist, 'peak_expedition')
    } else {
      pushMoment(longestDist, 'longest_distance')
      pushMoment(highestElev, 'highest_elevation')
    }

    const firstAct = yearActivities[0]
    if (firstAct) pushMoment(firstAct, 'new_year_opener')

    const longestRun = yearActivities
      .filter((a) => a.type === 'Run')
      .sort((a, b) => (b.distance || 0) - (a.distance || 0))[0]
    pushMoment(longestRun, 'longest_run')

    const fastestRun = yearActivities
      .filter((a) => {
        if (a.type !== 'Run' || !a.summary_polyline || a.summary_polyline.length <= 20) return false
        if ((a.distance || 0) < 4800) return false
        const sec = parseMovingTimeSeconds(a.moving_time)
        const km = a.distance / 1000
        if (sec <= 0 || km <= 0) return false
        const pace = sec / km
        return pace >= 180 && pace <= 480
      })
      .sort((a, b) => {
        const paceA = parseMovingTimeSeconds(a.moving_time) / (a.distance / 1000)
        const paceB = parseMovingTimeSeconds(b.moving_time) / (b.distance / 1000)
        return paceA - paceB
      })[0]
    pushMoment(fastestRun, 'fastest_run')

    const longestRide = yearActivities
      .filter((a) => a.type === 'Ride')
      .sort((a, b) => (b.distance || 0) - (a.distance || 0))[0]
    pushMoment(longestRide, 'longest_ride')

    const longestHike = yearActivities
      .filter((a) => a.type === 'Hike')
      .sort((a, b) => (b.distance || 0) - (a.distance || 0))[0]
    pushMoment(longestHike, 'longest_hike')

    const lastAct = yearActivities[yearActivities.length - 1]
    pushMoment(lastAct, 'year_finale')
  }

  const personaKey = resolvePersona(
    totals.elevationGainM,
    totals.distanceKm,
    countries.length,
    dominantSlot,
    sportBreakdown,
  )

  const habits: AnnualHabits = {
    timeSlots,
    dominantSlot,
    weekdayCount,
    weekendCount,
    weekendShare: totalCount > 0 ? weekendCount / totalCount : 0,
    hrZones,
    personaKey,
  }

  return {
    year,
    hasData: yearActivities.length > 0,
    dateRange:
      yearActivities.length > 0
        ? {
            start: getLocalDateKey(yearActivities[0].start_date_local),
            end: getLocalDateKey(yearActivities[yearActivities.length - 1].start_date_local),
          }
        : null,
    activities: yearActivities,
    totals,
    comparison,
    monthly,
    peakDistanceMonth,
    peakCountMonth,
    sportBreakdown,
    habits,
    highlights: { topMoments },
    footprints: {
      countries,
      provinces,
      tracks,
      heroTrack,
    },
    landmarks: computeLandmarks(yearActivities, supplementalLandmarks),
  }
}
