import { useMemo, useRef, useState } from 'react'
import { toPng } from 'html-to-image'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
} from 'recharts'
import {
  Award,
  Calendar,
  Clock,
  Download,
  Flame,
  Globe2,
  HeartPulse,
  Loader2,
  MapPin,
  Mountain,
  Route,
  Sparkles,
  Sun,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import type { Activity } from '../types'
import { useLocale } from '../hooks/useLocale'
import { getAvailableYears } from '../hooks/useActivities'
import { DEFAULT_GOAL } from '../config'
import {
  computeAnnualSummary,
  getActivityDisplayTitle,
  getSportCategory,
  getSupplementalLandmarks,
  selectPosterTracks,
  type MomentBadgeKey,
  type PersonaKey,
  type SportCategory,
  type TimeSlotKey,
} from '../utils/annualSummary'
import { getCountryName } from '../utils/countryStats'
import { renderTrackSVG } from '../utils/routeGeometry'
import { ChinaMap } from './ChinaMap'
import siteMetadata from '../static/site-metadata'

interface AnnualSummaryPageProps {
  activities: Activity[]
  dark: boolean
  onNavigate: (page: 'home' | 'tracks' | 'checkin' | 'summary') => void
  onSelectActivity: (activity: Activity) => void
}

type MonthlyMetric = 'distance' | 'elevation' | 'count'

const SPORT_COLORS: Record<SportCategory, string> = {
  Run: '#f97316',
  Hike: '#22c55e',
  Ride: '#3b82f6',
  Swim: '#06b6d4',
  Gym: '#ec4899',
}

const SPORT_LABELS: Record<'zh' | 'en', Record<SportCategory, string>> = {
  zh: { Run: '跑步', Hike: '徒步', Ride: '骑行', Swim: '游泳', Gym: '健身' },
  en: { Run: 'Run', Hike: 'Hike', Ride: 'Ride', Swim: 'Swim', Gym: 'Gym' },
}

const PERSONA_COPY: Record<
  'zh' | 'en',
  Record<PersonaKey, { title: string; subtitle: string }>
> = {
  zh: {
    alpine_expedition: {
      title: '山海远征者',
      subtitle: '跨越国界与海拔，用脚步丈量更大的世界。',
    },
    trail_explorer: {
      title: '荒野攀登者',
      subtitle: '比起平坦柏油路，你更偏爱山脊与陡坡的呼吸。',
    },
    distance_crusher: {
      title: '千公里行者',
      subtitle: '稳健而长情，用持续的里程积累属于自己的节奏。',
    },
    night_runner: {
      title: '城市夜训派',
      subtitle: '当暮色降临、城市亮起灯火，正是你出发的时刻。',
    },
    dawn_chaser: {
      title: '破晓追光者',
      subtitle: '在绝大多数人还未醒来前，你已经完成了今天的出发。',
    },
    all_rounder: {
      title: '全能运动家',
      subtitle: '不设边界，在多种运动切换中保持活力与热爱。',
    },
  },
  en: {
    alpine_expedition: {
      title: 'Alpine Voyager',
      subtitle: 'Crossing borders and ridgelines, measuring the world one step at a time.',
    },
    trail_explorer: {
      title: 'Trail Explorer',
      subtitle: 'Drawn to elevation and wild horizons over flat city streets.',
    },
    distance_crusher: {
      title: 'Distance Crusher',
      subtitle: 'Consistent and relentless, turning every mile into momentum.',
    },
    night_runner: {
      title: 'Evening Mover',
      subtitle: 'When dusk settles over the city lights, your session begins.',
    },
    dawn_chaser: {
      title: 'Dawn Chaser',
      subtitle: 'Out the door before the world wakes up.',
    },
    all_rounder: {
      title: 'All-Rounder',
      subtitle: 'Balanced across disciplines, staying sharp all year long.',
    },
  },
}

const BADGE_LABELS: Record<'zh' | 'en', Record<MomentBadgeKey, string>> = {
  zh: {
    peak_expedition: '年度之最 · 距离 & 爬升',
    longest_distance: '年度最长距离',
    highest_elevation: '年度最大爬升',
    new_year_opener: '年度开篇首秀',
    longest_run: '最长单次跑步',
    fastest_run: '最快户外配速',
    longest_ride: '最长单次骑行',
    longest_hike: '最长单次徒步',
    year_finale: '年度收官之战',
  },
  en: {
    peak_expedition: 'Peak Expedition · Distance & Climb',
    longest_distance: 'Longest Distance',
    highest_elevation: 'Biggest Climb',
    new_year_opener: 'Year Opener',
    longest_run: 'Longest Run',
    fastest_run: 'Fastest Outdoor Run',
    longest_ride: 'Longest Ride',
    longest_hike: 'Longest Hike',
    year_finale: 'Year Finale',
  },
}

const TIME_SLOT_LABELS: Record<'zh' | 'en', Record<TimeSlotKey, { label: string; range: string }>> = {
  zh: {
    earlyMorning: { label: '清晨', range: '05–08' },
    morning: { label: '上午', range: '08–12' },
    afternoon: { label: '午后', range: '12–18' },
    evening: { label: '傍晚', range: '18–22' },
    night: { label: '深夜', range: '22–05' },
  },
  en: {
    earlyMorning: { label: 'Dawn', range: '05–08' },
    morning: { label: 'Morning', range: '08–12' },
    afternoon: { label: 'Afternoon', range: '12–18' },
    evening: { label: 'Evening', range: '18–22' },
    night: { label: 'Night', range: '22–05' },
  },
}

function formatDurationLong(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

function formatPaceSec(secPerKm: number): string {
  const m = Math.floor(secPerKm / 60)
  const s = Math.round(secPerKm % 60)
  return `${m}'${String(s).padStart(2, '0')}"`
}

function formatShortDate(dateLocal: string, locale: 'zh' | 'en'): string {
  const m = Number(dateLocal.slice(5, 7))
  const d = Number(dateLocal.slice(8, 10))
  if (locale === 'zh') return `${m}月${d}日`
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${months[m - 1] ?? m} ${d}`
}

function YoYPill({ pct, prevYear }: { pct: number | null; prevYear: number }) {
  if (pct === null) return null
  const up = pct >= 0
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[11px] font-mono px-1.5 py-0.5 rounded-full ${
        up
          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
          : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
      }`}
    >
      {up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
      {up ? '+' : ''}
      {pct}% vs {prevYear}
    </span>
  )
}

function SectionHeading({
  index,
  title,
  subtitle,
}: {
  index: string
  title: string
  subtitle?: string
}) {
  return (
    <div className="mb-5">
      <div className="flex items-center gap-2.5 mb-1">
        <span className="text-[11px] font-mono font-bold tracking-widest uppercase px-2 py-0.5 rounded-md bg-[var(--color-accent)]/12 text-[var(--color-accent)]">
          {index}
        </span>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-text)]">
          {title}
        </h2>
      </div>
      {subtitle && <p className="text-sm text-[var(--color-muted)]">{subtitle}</p>}
    </div>
  )
}

export function AnnualSummaryPage({
  activities,
  dark,
  onNavigate,
  onSelectActivity,
}: AnnualSummaryPageProps) {
  const { locale } = useLocale()
  const years = useMemo(() => getAvailableYears(activities), [activities])
  const defaultYear = useMemo(() => {
    if (years.includes(2026)) return 2026
    return years[0] ?? new Date().getFullYear()
  }, [years])

  const [selectedYear, setSelectedYear] = useState<number>(defaultYear)
  const [monthlyMetric, setMonthlyMetric] = useState<MonthlyMetric>('distance')
  const [posterDark, setPosterDark] = useState<boolean>(dark)
  const [exporting, setExporting] = useState<boolean>(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const posterRef = useRef<HTMLDivElement>(null)

  const yearlyGoalKm = DEFAULT_GOAL.unit === 'distance' ? DEFAULT_GOAL.yearly : undefined
  const summary = useMemo(
    () =>
      computeAnnualSummary(
        activities,
        selectedYear,
        yearlyGoalKm,
        getSupplementalLandmarks(selectedYear),
      ),
    [activities, selectedYear, yearlyGoalKm],
  )

  const zh = locale === 'zh'
  const persona = PERSONA_COPY[locale][summary.habits.personaKey]
  const dominantSlotMeta = TIME_SLOT_LABELS[locale][summary.habits.dominantSlot]

  const heroPoints = useMemo(() => {
    const poly = summary.footprints.heroTrack?.summary_polyline
    return poly ? renderTrackSVG(poly, 320) : ''
  }, [summary.footprints.heroTrack])

  const chartData = useMemo(() => {
    return summary.monthly.map((m) => ({
      ...m,
      label: zh ? `${m.month}月` : `${m.month}M`,
    }))
  }, [summary.monthly, zh])

  const anchors = useMemo(
    () => [
      { id: 'summary-overview', label: zh ? '概览' : 'Overview' },
      { id: 'summary-monthly', label: zh ? '月度节奏' : 'Monthly' },
      { id: 'summary-habits', label: zh ? '习惯画像' : 'Habits' },
      { id: 'summary-highlights', label: zh ? '高光时刻' : 'Highlights' },
      { id: 'summary-footprints', label: zh ? '足迹轨迹' : 'Footprints' },
      { id: 'summary-poster', label: zh ? '分享海报' : 'Poster' },
    ],
    [zh],
  )

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const handleExportPoster = async () => {
    if (!posterRef.current || exporting) return
    setExporting(true)
    setExportError(null)
    try {
      await new Promise((resolve) => requestAnimationFrame(resolve))
      const dataUrl = await toPng(posterRef.current, {
        pixelRatio: 2,
        backgroundColor: posterDark ? '#0d1117' : '#ffffff',
      })
      const link = document.createElement('a')
      link.download = `tracks-${summary.year}-summary.png`
      link.href = dataUrl
      document.body.appendChild(link)
      link.click()
      link.remove()
    } catch (err) {
      console.error('Poster export failed:', err)
      setExportError(zh ? '导出失败，请重试。' : 'Export failed, please try again.')
    } finally {
      setExporting(false)
    }
  }

  const monthName = (m: number) => (zh ? `${m} 月` : new Date(2026, m - 1, 1).toLocaleString('en-US', { month: 'short' }))

  const maxSlotCount = Math.max(1, ...summary.habits.timeSlots.map((s) => s.count))
  const totalHrTracked = summary.habits.hrZones.reduce((s, z) => s + z.count, 0)
  const posterTracks = selectPosterTracks(summary.footprints.tracks, summary.year, 6)
  const galleryTracks = summary.footprints.tracks.slice(0, 36)

  const tooltipBg = dark ? '#161b22' : '#ffffff'
  const tooltipBorder = dark ? '#30363d' : '#d0d7de'
  const tooltipText = dark ? '#e6edf3' : '#1f2328'
  const axisColor = dark ? '#8b949e' : '#656d76'
  const gridColor = dark ? 'rgba(139,148,158,0.12)' : 'rgba(101,109,118,0.14)'

  return (
    <main className="max-w-[1160px] mx-auto px-4 sm:px-6 py-6 space-y-12 sm:space-y-16">
      {/* Top Year Switcher & Chapter Anchor Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--color-border)]">
        <div className="flex items-center gap-2 overflow-x-auto">
          {years.map((y) => (
            <button
              key={y}
              onClick={() => setSelectedYear(y)}
              className={`px-3.5 py-1.5 rounded-full text-sm font-mono font-semibold transition-all ${
                y === selectedYear
                  ? 'bg-[var(--color-accent)] text-white shadow-sm'
                  : 'bg-[var(--color-card)] border border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              {y}
            </button>
          ))}
        </div>

        {summary.hasData && (
          <div className="flex items-center gap-2 overflow-x-auto">
            <nav className="hidden md:flex items-center gap-1">
              {anchors.map((item) => (
                <button
                  key={item.id}
                  onClick={() => scrollToSection(item.id)}
                  className="px-2.5 py-1 rounded-md text-xs text-[var(--color-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-card)] transition-colors whitespace-nowrap"
                >
                  {item.label}
                </button>
              ))}
            </nav>
            <button
              onClick={() => scrollToSection('summary-poster')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--color-card)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[var(--color-accent)]/50 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[var(--color-accent)]" />
              {zh ? '导出海报' : 'Export Poster'}
            </button>
          </div>
        )}
      </div>

      {!summary.hasData ? (
        <div className="bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl p-12 text-center">
          <p className="text-lg font-semibold text-[var(--color-text)]">
            {zh ? `${selectedYear} 年暂无运动记录` : `No activities recorded in ${selectedYear}`}
          </p>
          <p className="text-sm text-[var(--color-muted)] mt-2">
            {zh ? '切换上方年份查看其他年度总结。' : 'Switch to another year above to view its report.'}
          </p>
        </div>
      ) : (
        <>
          {/* 01 Hero Banner */}
          <section
            id="summary-hero"
            className="relative overflow-hidden rounded-3xl border border-[var(--color-border)] bg-[var(--color-card)] p-7 sm:p-12"
          >
            {/* Subtle ambient gradient */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 82% 20%, rgba(168,85,247,0.16), transparent 48%), radial-gradient(circle at 12% 85%, rgba(249,115,22,0.14), transparent 46%)',
              }}
            />

            {/* Hero GPS silhouette */}
            {heroPoints && (
              <svg
                viewBox="0 0 320 320"
                className="pointer-events-none absolute -right-10 -bottom-10 w-[260px] h-[260px] sm:w-[340px] sm:h-[340px] opacity-[0.14] dark:opacity-[0.2]"
                aria-hidden="true"
              >
                <polyline
                  points={heroPoints}
                  fill="none"
                  stroke="var(--color-accent)"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}

            <div className="relative z-10 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium tracking-wider uppercase px-3 py-1 rounded-full bg-[var(--color-accent)]/12 text-[var(--color-accent)] mb-5">
                <Sparkles className="w-3.5 h-3.5" />
                {zh ? `行迹 · ${summary.year} 年度报告` : `Tracks · ${summary.year} Year in Review`}
              </div>

              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 mb-3">
                <span className="text-6xl sm:text-8xl font-black font-mono tracking-tighter leading-none text-[var(--color-text)]">
                  {summary.year}
                </span>
                <span className="text-2xl sm:text-4xl font-bold text-[var(--color-accent)]">
                  {persona.title}
                </span>
              </div>

              <p className="text-base sm:text-lg text-[var(--color-text)]/85 leading-relaxed mb-6">
                {persona.subtitle}{' '}
                {summary.dateRange && (
                  <span className="text-[var(--color-muted)]">
                    {zh
                      ? `从 ${formatShortDate(summary.dateRange.start, 'zh')} 出发，到 ${formatShortDate(summary.dateRange.end, 'zh')}，你共记录了 ${summary.totals.count} 次出发。`
                      : `From ${formatShortDate(summary.dateRange.start, 'en')} to ${formatShortDate(summary.dateRange.end, 'en')}, you logged ${summary.totals.count} sessions.`}
                  </span>
                )}
              </p>

              <div className="flex flex-wrap gap-2">
                {summary.totals.everestMultiple >= 0.5 && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)]">
                    <Mountain className="w-3.5 h-3.5 text-emerald-500" />
                    {zh
                      ? `累计爬升 ≈ ${summary.totals.everestMultiple.toFixed(1)} 座珠峰`
                      : `≈ ${summary.totals.everestMultiple.toFixed(1)}× Everest`}
                  </span>
                )}
                {summary.footprints.countries.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)]">
                    <Globe2 className="w-3.5 h-3.5 text-blue-500" />
                    {zh
                      ? `踏足 ${summary.footprints.countries.length} 个国家`
                      : `${summary.footprints.countries.length} countries visited`}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)]">
                  <Sun className="w-3.5 h-3.5 text-orange-500" />
                  {zh
                    ? `偏好${dominantSlotMeta.label}出发 (${dominantSlotMeta.range})`
                    : `Peak slot: ${dominantSlotMeta.label} (${dominantSlotMeta.range})`}
                </span>
              </div>
            </div>
          </section>

          {/* 02 Core Stats & YoY Growth */}
          <section id="summary-overview" className="scroll-mt-24">
            <SectionHeading
              index="01"
              title={zh ? '年度总览' : 'Year at a Glance'}
              subtitle={
                summary.comparison
                  ? zh
                    ? `关键指标与 ${summary.comparison.prevYear} 年全年对比`
                    : `Key totals compared against full-year ${summary.comparison.prevYear}`
                  : zh
                    ? `${summary.year} 年全年运动汇总`
                    : `Full-year movement summary for ${summary.year}`
              }
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Distance */}
              <div className="bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-medium text-[var(--color-muted)]">
                    {zh ? '总距离' : 'Total Distance'}
                  </span>
                  <Route className="w-4 h-4 text-orange-500" />
                </div>
                <div>
                  <p className="text-3xl font-black font-mono tracking-tight text-[var(--color-text)]">
                    {summary.totals.distanceKm.toLocaleString()}
                    <span className="text-sm font-normal text-[var(--color-muted)] ml-1">km</span>
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    {summary.comparison && (
                      <YoYPill pct={summary.comparison.distancePct} prevYear={summary.comparison.prevYear} />
                    )}
                  </div>
                  {summary.totals.goalPercent !== null && yearlyGoalKm && (
                    <div className="mt-3">
                      <div className="flex justify-between text-[11px] text-[var(--color-muted)] mb-1">
                        <span>{zh ? `年度目标 ${yearlyGoalKm} km` : `Goal ${yearlyGoalKm} km`}</span>
                        <span className="font-mono font-semibold text-[var(--color-text)]">
                          {summary.totals.goalPercent}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--color-bg)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--color-accent)] transition-all duration-500"
                          style={{ width: `${Math.min(100, summary.totals.goalPercent)}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Duration */}
              <div className="bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-medium text-[var(--color-muted)]">
                    {zh ? '运动总时长' : 'Moving Time'}
                  </span>
                  <Clock className="w-4 h-4 text-blue-500" />
                </div>
                <div>
                  <p className="text-3xl font-black font-mono tracking-tight text-[var(--color-text)]">
                    {summary.totals.durationHours.toLocaleString()}
                    <span className="text-sm font-normal text-[var(--color-muted)] ml-1">h</span>
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    {summary.comparison && (
                      <YoYPill pct={summary.comparison.durationPct} prevYear={summary.comparison.prevYear} />
                    )}
                  </div>
                  <p className="mt-2 text-xs text-[var(--color-muted)]">
                    {zh
                      ? `相当于连续运动 ${(summary.totals.durationHours / 24).toFixed(1)} 天`
                      : `Equals ${(summary.totals.durationHours / 24).toFixed(1)} full days`}
                  </p>
                </div>
              </div>

              {/* Elevation */}
              <div className="bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-medium text-[var(--color-muted)]">
                    {zh ? '累计爬升' : 'Elevation Gain'}
                  </span>
                  <Mountain className="w-4 h-4 text-emerald-500" />
                </div>
                <div>
                  <p className="text-3xl font-black font-mono tracking-tight text-[var(--color-text)]">
                    {summary.totals.elevationGainM.toLocaleString()}
                    <span className="text-sm font-normal text-[var(--color-muted)] ml-1">m</span>
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    {summary.comparison && (
                      <YoYPill pct={summary.comparison.elevationPct} prevYear={summary.comparison.prevYear} />
                    )}
                  </div>
                  <p className="mt-2 text-xs text-[var(--color-muted)]">
                    {zh
                      ? `≈ ${summary.totals.everestMultiple.toFixed(2)} 座珠穆朗玛峰`
                      : `≈ ${summary.totals.everestMultiple.toFixed(2)}× Mt. Everest`}
                  </p>
                </div>
              </div>

              {/* Sessions & Days */}
              <div className="bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-medium text-[var(--color-muted)]">
                    {zh ? '活跃与坚持' : 'Consistency'}
                  </span>
                  <Flame className="w-4 h-4 text-rose-500" />
                </div>
                <div>
                  <p className="text-3xl font-black font-mono tracking-tight text-[var(--color-text)]">
                    {summary.totals.count}
                    <span className="text-sm font-normal text-[var(--color-muted)] ml-1">
                      {zh ? '次' : 'sessions'}
                    </span>
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {zh ? `${summary.totals.activeDays} 天活跃` : `${summary.totals.activeDays} active days`}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[var(--color-muted)]">
                    {zh
                      ? `最长连续 ${summary.totals.longestStreakDays} 天`
                      : `Best streak: ${summary.totals.longestStreakDays} days`}
                    {summary.comparison && (
                      <span className="ml-1.5 font-mono">
                        ({summary.comparison.countDiff >= 0 ? '+' : ''}
                        {summary.comparison.countDiff} vs {summary.comparison.prevYear})
                      </span>
                    )}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* 03 Monthly Rhythm */}
          <section id="summary-monthly" className="scroll-mt-24">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
              <div>
                <div className="flex items-center gap-2.5 mb-1">
                  <span className="text-[11px] font-mono font-bold tracking-widest uppercase px-2 py-0.5 rounded-md bg-[var(--color-accent)]/12 text-[var(--color-accent)]">
                    02
                  </span>
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-text)]">
                    {zh ? '月度节奏' : 'Monthly Rhythm'}
                  </h2>
                </div>
                <p className="text-sm text-[var(--color-muted)]">
                  {zh ? '回看这一年 12 个月的起伏与巅峰。' : 'Twelve months of momentum, peaks, and recovery.'}
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--color-card)] border border-[var(--color-border)]">
                {(
                  [
                    { key: 'distance', label: zh ? '里程 km' : 'Distance' },
                    { key: 'elevation', label: zh ? '爬升 m' : 'Elevation' },
                    { key: 'count', label: zh ? '次数' : 'Sessions' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    onClick={() => setMonthlyMetric(opt.key)}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                      monthlyMetric === opt.key
                        ? 'bg-[var(--color-accent)] text-white'
                        : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl p-5 sm:p-6">
              {/* Peak Callouts */}
              <div className="flex flex-wrap gap-3 mb-5">
                {summary.peakDistanceMonth && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs">
                    <span className="w-2 h-2 rounded-full bg-orange-500" />
                    <span className="text-[var(--color-muted)]">{zh ? '里程巅峰月' : 'Peak distance'}</span>
                    <span className="font-mono font-bold text-[var(--color-text)]">
                      {monthName(summary.peakDistanceMonth.month)} · {summary.peakDistanceMonth.distanceKm} km
                    </span>
                  </div>
                )}
                {summary.peakCountMonth && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-xs">
                    <span className="w-2 h-2 rounded-full bg-[var(--color-accent)]" />
                    <span className="text-[var(--color-muted)]">{zh ? '最勤奋月' : 'Most active'}</span>
                    <span className="font-mono font-bold text-[var(--color-text)]">
                      {monthName(summary.peakCountMonth.month)} · {summary.peakCountMonth.count}
                      {zh ? ' 次' : '×'}
                    </span>
                  </div>
                )}
              </div>

              <div className="h-[280px] sm:h-[320px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: axisColor, fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: axisColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: dark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)' }}
                      contentStyle={{
                        backgroundColor: tooltipBg,
                        borderColor: tooltipBorder,
                        borderRadius: 12,
                        fontSize: 12,
                        color: tooltipText,
                      }}
                    />
                    {monthlyMetric === 'distance' ? (
                      <>
                        {(['Run', 'Hike', 'Ride', 'Swim', 'Gym'] as SportCategory[]).map((cat) =>
                          summary.sportBreakdown.some((s) => s.category === cat) ? (
                            <Bar
                              key={cat}
                              dataKey={cat}
                              name={`${SPORT_LABELS[locale][cat]} (km)`}
                              stackId="dist"
                              fill={SPORT_COLORS[cat]}
                              radius={[0, 0, 0, 0]}
                            />
                          ) : null,
                        )}
                      </>
                    ) : monthlyMetric === 'elevation' ? (
                      <Bar
                        dataKey="elevationGainM"
                        name={zh ? '爬升 (m)' : 'Elevation (m)'}
                        radius={[6, 6, 0, 0]}
                      >
                        {chartData.map((entry) => (
                          <Cell
                            key={entry.month}
                            fill={
                              summary.peakDistanceMonth?.month === entry.month
                                ? '#22c55e'
                                : 'rgba(34,197,94,0.62)'
                            }
                          />
                        ))}
                      </Bar>
                    ) : (
                      <Bar
                        dataKey="count"
                        name={zh ? '次数' : 'Sessions'}
                        radius={[6, 6, 0, 0]}
                      >
                        {chartData.map((entry) => (
                          <Cell
                            key={entry.month}
                            fill={
                              summary.peakCountMonth?.month === entry.month
                                ? '#a855f7'
                                : 'rgba(168,85,247,0.6)'
                            }
                          />
                        ))}
                      </Bar>
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* 04 Sport Mix & Habits */}
          <section id="summary-habits" className="scroll-mt-24">
            <SectionHeading
              index="03"
              title={zh ? '运动构成与习惯画像' : 'Sport Mix & Habits'}
              subtitle={
                zh
                  ? '看清你的精力分配、偏好出发时段与心率区间。'
                  : 'How you split your disciplines, training hours, and effort.'
              }
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Sport Breakdown */}
              <div className="bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl p-5 sm:p-6">
                <h3 className="text-sm font-semibold text-[var(--color-text)] mb-4">
                  {zh ? '项目分布（按里程占比）' : 'Discipline Breakdown'}
                </h3>

                {/* Stacked bar */}
                <div className="h-3 rounded-full overflow-hidden flex gap-0.5 bg-[var(--color-bg)] mb-5">
                  {summary.sportBreakdown.map((item) => (
                    <div
                      key={item.category}
                      title={`${SPORT_LABELS[locale][item.category]} ${item.distanceKm} km`}
                      style={{
                        width: `${Math.max(item.distanceShare * 100, item.count > 0 ? 3 : 0)}%`,
                        backgroundColor: SPORT_COLORS[item.category],
                      }}
                    />
                  ))}
                </div>

                <div className="space-y-3.5">
                  {summary.sportBreakdown.map((item) => (
                    <div key={item.category} className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: SPORT_COLORS[item.category] }}
                        />
                        <span className="text-sm font-medium text-[var(--color-text)]">
                          {SPORT_LABELS[locale][item.category]}
                        </span>
                        <span className="text-xs text-[var(--color-muted)] font-mono">
                          {item.count}
                          {zh ? '次' : '×'}
                        </span>
                      </div>
                      <div className="text-right font-mono text-xs sm:text-sm">
                        <span className="font-bold text-[var(--color-text)]">
                          {item.distanceKm} km
                        </span>
                        <span className="text-[var(--color-muted)] ml-2">
                          {item.durationHours}h · {(item.distanceShare * 100).toFixed(0)}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Habits: Time Slots + Weekday/Weekend + HR */}
              <div className="bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl p-5 sm:p-6 space-y-6">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-[var(--color-text)]">
                      {zh ? '出发时段分布' : 'Time of Day'}
                    </h3>
                    <span className="text-xs text-[var(--color-accent)] font-medium">
                      {zh
                        ? `最常在${dominantSlotMeta.label} (${dominantSlotMeta.range})`
                        : `Peak: ${dominantSlotMeta.label}`}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {summary.habits.timeSlots.map((slot) => {
                      const meta = TIME_SLOT_LABELS[locale][slot.key]
                      const isPeak = slot.key === summary.habits.dominantSlot && slot.count > 0
                      return (
                        <div key={slot.key} className="grid grid-cols-[78px_1fr_52px] items-center gap-3">
                          <span className="text-xs text-[var(--color-muted)]">
                            {meta.label} <span className="font-mono opacity-75">{meta.range}</span>
                          </span>
                          <div className="h-2.5 rounded-full bg-[var(--color-bg)] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{
                                width: `${(slot.count / maxSlotCount) * 100}%`,
                                backgroundColor: isPeak ? 'var(--color-accent)' : 'rgba(148,163,184,0.45)',
                              }}
                            />
                          </div>
                          <span className="text-xs font-mono text-right text-[var(--color-text)]">
                            {slot.count} ({Math.round(slot.share * 100)}%)
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Weekday vs Weekend */}
                <div className="pt-4 border-t border-[var(--color-border)]">
                  <div className="flex justify-between text-xs mb-2">
                    <span className="text-[var(--color-muted)]">
                      {zh ? `工作日 ${summary.habits.weekdayCount} 次` : `Weekday ${summary.habits.weekdayCount}`}
                    </span>
                    <span className="text-[var(--color-muted)]">
                      {zh ? `周末 ${summary.habits.weekendCount} 次` : `Weekend ${summary.habits.weekendCount}`}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full overflow-hidden flex bg-[var(--color-bg)]">
                    <div
                      className="h-full bg-orange-500"
                      style={{ width: `${(1 - summary.habits.weekendShare) * 100}%` }}
                    />
                    <div
                      className="h-full bg-blue-500"
                      style={{ width: `${summary.habits.weekendShare * 100}%` }}
                    />
                  </div>
                </div>

                {/* Heart Rate summary */}
                {summary.totals.avgHeartRate !== null && totalHrTracked > 0 && (
                  <div className="pt-4 border-t border-[var(--color-border)]">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-[var(--color-text)] inline-flex items-center gap-1.5">
                        <HeartPulse className="w-3.5 h-3.5 text-rose-500" />
                        {zh ? '平均心率分布' : 'Average HR Zones'}
                      </span>
                      <span className="text-xs font-mono text-[var(--color-muted)]">
                        {zh ? '均值' : 'Avg'} {summary.totals.avgHeartRate} · {zh ? '峰值' : 'Max'}{' '}
                        {summary.totals.maxAvgHeartRate} bpm
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full overflow-hidden flex gap-0.5 bg-[var(--color-bg)] mb-2">
                      {summary.habits.hrZones.map((zone, idx) => {
                        const colors = ['#38bdf8', '#22c55e', '#f97316', '#ef4444']
                        return (
                          <div
                            key={zone.key}
                            title={`${zone.key} bpm: ${zone.count}`}
                            style={{ width: `${zone.share * 100}%`, backgroundColor: colors[idx] }}
                          />
                        )
                      })}
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-mono text-[var(--color-muted)]">
                      {summary.habits.hrZones.map((zone) => (
                        <span key={zone.key}>
                          {zone.key}: {zone.count}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 05 Top Moments */}
          {summary.highlights.topMoments.length > 0 && (
            <section id="summary-highlights" className="scroll-mt-24">
              <SectionHeading
                index="04"
                title={zh ? '年度高光时刻' : 'Top Moments'}
                subtitle={
                  zh
                    ? '点击任意卡片可回到首页查看该次运动的完整轨迹。'
                    : 'Click any card to jump to the dashboard and inspect its full route.'
                }
              />

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {summary.highlights.topMoments.map((moment) => {
                  const cat = getSportCategory(moment.activity.type)
                  const color = SPORT_COLORS[cat]
                  const thumb = moment.activity.summary_polyline
                    ? renderTrackSVG(moment.activity.summary_polyline, 88)
                    : ''
                  return (
                    <button
                      key={`${moment.badge}-${moment.activity.run_id}`}
                      type="button"
                      onClick={() => onSelectActivity(moment.activity)}
                      className="text-left group bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl p-5 hover:border-[var(--color-accent)]/50 hover:shadow-lg hover:shadow-[var(--color-accent)]/5 transition-all flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <span
                            className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full mb-2"
                            style={{ backgroundColor: `${color}1f`, color }}
                          >
                            <Award className="w-3 h-3" />
                            {BADGE_LABELS[locale][moment.badge]}
                          </span>
                          <h3 className="text-base font-bold text-[var(--color-text)] truncate group-hover:text-[var(--color-accent)] transition-colors">
                            {getActivityDisplayTitle(moment.activity, locale)}
                          </h3>
                          <p className="text-xs text-[var(--color-muted)] mt-0.5 flex items-center gap-1.5 flex-wrap">
                            <span>{formatShortDate(moment.activity.start_date_local, locale)}</span>
                            {moment.activity.location_country && (
                              <>
                                <span>·</span>
                                <span className="truncate max-w-[140px]">
                                  {moment.activity.location_country}
                                </span>
                              </>
                            )}
                          </p>
                        </div>

                        {thumb && (
                          <svg
                            width={68}
                            height={68}
                            viewBox="0 0 88 88"
                            className="shrink-0 opacity-85 group-hover:opacity-100 transition-opacity"
                          >
                            <polyline
                              points={thumb}
                              fill="none"
                              stroke={color}
                              strokeWidth="3.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[var(--color-border)] font-mono">
                        <div>
                          <p className="text-[10px] text-[var(--color-muted)]">{zh ? '距离' : 'Dist'}</p>
                          <p className="text-sm font-bold text-[var(--color-text)]">{moment.distanceKm} km</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[var(--color-muted)]">{zh ? '爬升' : 'Elev'}</p>
                          <p className="text-sm font-bold text-[var(--color-text)]">
                            {moment.elevationGainM > 0 ? `+${moment.elevationGainM}m` : '--'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[var(--color-muted)]">
                            {moment.badge === 'fastest_run' && moment.paceSecPerKm
                              ? zh
                                ? '配速'
                                : 'Pace'
                              : zh
                                ? '时长'
                                : 'Time'}
                          </p>
                          <p className="text-sm font-bold text-[var(--color-text)]">
                            {moment.badge === 'fastest_run' && moment.paceSecPerKm
                              ? formatPaceSec(moment.paceSecPerKm)
                              : formatDurationLong(moment.durationSeconds)}
                          </p>
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            </section>
          )}

          {/* 06 Footprints & Track Wall */}
          <section id="summary-footprints" className="scroll-mt-24">
            <SectionHeading
              index="05"
              title={zh ? '足迹版图与轨迹墙' : 'Footprints & Track Gallery'}
              subtitle={
                zh
                  ? `${summary.footprints.countries.length} 个国家 · ${summary.footprints.provinces.length} 个中国省级行政区 · ${summary.footprints.tracks.length} 条 GPS 轨迹`
                  : `${summary.footprints.countries.length} countries · ${summary.footprints.provinces.length} provinces · ${summary.footprints.tracks.length} GPS tracks`
              }
            />

            <div className="space-y-5">
              {/* Countries pills */}
              {summary.footprints.countries.length > 0 && (
                <div className="flex flex-wrap gap-2.5">
                  {summary.footprints.countries.map((c) => (
                    <div
                      key={c.code}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--color-card)] border border-[var(--color-border)]"
                    >
                      <span className="text-lg leading-none">{c.flag}</span>
                      <span className="text-sm font-semibold text-[var(--color-text)]">
                        {getCountryName(c.code, locale)}
                      </span>
                      <span className="text-xs font-mono text-[var(--color-muted)]">
                        {c.count}
                        {zh ? '次' : '×'} · {c.distanceKm} km
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Shanghai Signature Landmarks */}
              {(summary.landmarks.sanlin.laps > 0 || summary.landmarks.shuangzi.summits > 0) && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[var(--color-accent)]" />
                    <h3 className="text-sm font-semibold text-[var(--color-text)]">
                      {zh ? '专属地标彩蛋 · 上海主场' : 'Signature Landmarks · Shanghai'}
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {summary.landmarks.sanlin.laps > 0 && (() => {
                      const { sanlin } = summary.landmarks
                      const pts = sanlin.samplePolyline ? renderTrackSVG(sanlin.samplePolyline, 76) : ''
                      const avgPerLap = sanlin.exactLaps > 0 ? Math.round((sanlin.distanceKm * 1000) / sanlin.exactLaps) : 550
                      return (
                        <div className="bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl p-5 flex items-center justify-between gap-4 hover:border-orange-500/40 transition-colors">
                          <div className="min-w-0">
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-orange-500/12 text-orange-500 mb-2">
                              <Route className="w-3 h-3" />
                              {zh ? '三林体育中心运动场' : 'Sanlin Sports Center Field'}
                            </span>
                            <div className="flex items-baseline gap-2">
                              <span className="text-4xl font-black font-mono tracking-tight text-[var(--color-text)]">
                                {sanlin.laps}
                              </span>
                              <span className="text-sm font-semibold text-[var(--color-muted)]">
                                {zh ? '圈' : 'laps'}
                              </span>
                              <span className="text-xs font-mono text-[var(--color-muted)]">
                                ({sanlin.exactLaps})
                              </span>
                            </div>
                            <p className="text-xs text-[var(--color-muted)] mt-1.5 font-mono">
                              {zh
                                ? `${sanlin.runs} 次出发 · ${sanlin.distanceKm} km · 约 ${avgPerLap}m/圈`
                                : `${sanlin.runs} runs · ${sanlin.distanceKm} km · ~${avgPerLap}m/lap`}
                            </p>
                          </div>
                          {pts && (
                            <svg width={68} height={68} viewBox="0 0 76 76" className="shrink-0 opacity-90">
                              <polyline
                                points={pts}
                                fill="none"
                                stroke="#f97316"
                                strokeWidth="2.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          )}
                        </div>
                      )
                    })()}

                    {summary.landmarks.shuangzi.summits > 0 && (() => {
                      const { shuangzi } = summary.landmarks
                      const pts = shuangzi.samplePolyline ? renderTrackSVG(shuangzi.samplePolyline, 76) : ''
                      return (
                        <div className="bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl p-5 flex items-center justify-between gap-4 hover:border-emerald-500/40 transition-colors">
                          <div className="min-w-0">
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-500 mb-2">
                              <Mountain className="w-3 h-3" />
                              {zh ? '世博文化公园 · 双子山' : 'Twin Hills · Expo Park'}
                            </span>
                            <div className="flex items-baseline gap-2">
                              <span className="text-4xl font-black font-mono tracking-tight text-[var(--color-text)]">
                                {shuangzi.summits}
                              </span>
                              <span className="text-sm font-semibold text-[var(--color-muted)]">
                                {zh ? '次登顶' : 'summits'}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--color-muted)] mt-1.5 font-mono">
                              {zh
                                ? `48m 东主峰 · ${shuangzi.runs} 场${shuangzi.supplementalRuns > 0 ? `（含 Strava ${shuangzi.supplementalRuns} 场）` : ''} · ${shuangzi.distanceKm} km · +${shuangzi.elevationGainM.toLocaleString()}m`
                                : `48m East Peak · ${shuangzi.runs} sessions${shuangzi.supplementalRuns > 0 ? ` (incl. ${shuangzi.supplementalRuns} Strava)` : ''} · ${shuangzi.distanceKm} km · +${shuangzi.elevationGainM.toLocaleString()}m`}
                            </p>
                          </div>
                          {pts && (
                            <svg width={68} height={68} viewBox="0 0 76 76" className="shrink-0 opacity-90">
                              <polyline
                                points={pts}
                                fill="none"
                                stroke="#22c55e"
                                strokeWidth="2.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          )}
                        </div>
                      )
                    })()}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-5 items-start">
                <div className="space-y-4">
                  <ChinaMap activities={summary.activities} filter="all" />
                  {summary.footprints.provinces.length > 0 && (
                    <div className="bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl p-4">
                      <h3 className="text-xs font-semibold text-[var(--color-muted)] mb-3 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                        {zh ? '点亮的国内省份' : 'Provinces Visited'}
                      </h3>
                      <div className="space-y-2">
                        {summary.footprints.provinces.map((p) => (
                          <div key={p.name} className="flex items-center justify-between text-xs">
                            <span className="text-[var(--color-text)] font-medium">{p.name}</span>
                            <span className="font-mono text-[var(--color-muted)]">
                              {p.count}
                              {zh ? '次' : '×'} · {p.distanceKm} km
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Year SVG track mosaic */}
                <div className="bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl p-5">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <h3 className="text-sm font-semibold text-[var(--color-text)]">
                      {zh
                        ? `${summary.year} 年 GPS 轨迹精选 (${galleryTracks.length}/${summary.footprints.tracks.length})`
                        : `${summary.year} GPS Tracks (${galleryTracks.length}/${summary.footprints.tracks.length})`}
                    </h3>
                    <button
                      onClick={() => onNavigate('tracks')}
                      className="text-xs text-[var(--color-accent)] hover:underline"
                    >
                      {zh ? '查看全部轨迹墙 →' : 'Open Track Wall →'}
                    </button>
                  </div>

                  {galleryTracks.length === 0 ? (
                    <p className="text-sm text-[var(--color-muted)] py-12 text-center">
                      {zh ? '该年份暂无 GPS 轨迹数据。' : 'No GPS tracks available for this year.'}
                    </p>
                  ) : (
                    <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
                      {galleryTracks.map((act) => {
                        const pts = renderTrackSVG(act.summary_polyline!, 64)
                        if (!pts) return null
                        const color = SPORT_COLORS[getSportCategory(act.type)]
                        return (
                          <button
                            key={act.run_id}
                            type="button"
                            onClick={() => onSelectActivity(act)}
                            title={`${getActivityDisplayTitle(act, locale)} · ${(act.distance / 1000).toFixed(1)} km`}
                            className="aspect-square rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] hover:border-[var(--color-accent)]/60 flex items-center justify-center p-1.5 transition-all group"
                          >
                            <svg viewBox="0 0 64 64" className="w-full h-full opacity-80 group-hover:opacity-100">
                              <polyline
                                points={pts}
                                fill="none"
                                stroke={color}
                                strokeWidth="2.4"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* 07 Shareable Annual Poster */}
          <section id="summary-poster" className="scroll-mt-24">
            <SectionHeading
              index="06"
              title={zh ? '年度分享海报' : 'Shareable Poster'}
              subtitle={
                zh
                  ? '一键导出高清 PNG 明信片，留存你的年度运动印记。'
                  : 'Download a crisp PNG postcard capturing your year in motion.'
              }
            />

            <div className="flex flex-wrap items-center justify-center gap-3 mb-6">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--color-card)] border border-[var(--color-border)]">
                <button
                  onClick={() => setPosterDark(true)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    posterDark ? 'bg-[var(--color-accent)] text-white' : 'text-[var(--color-muted)]'
                  }`}
                >
                  {zh ? '深色海报' : 'Dark'}
                </button>
                <button
                  onClick={() => setPosterDark(false)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    !posterDark ? 'bg-[var(--color-accent)] text-white' : 'text-[var(--color-muted)]'
                  }`}
                >
                  {zh ? '浅色海报' : 'Light'}
                </button>
              </div>

              <button
                onClick={() => void handleExportPoster()}
                disabled={exporting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--color-accent)] text-white text-xs sm:text-sm font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity shadow-sm"
              >
                {exporting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                {exporting
                  ? zh
                    ? '生成海报中...'
                    : 'Rendering...'
                  : zh
                    ? '导出 PNG 海报'
                    : 'Export PNG Poster'}
              </button>
            </div>

            {exportError && (
              <p className="text-center text-xs text-rose-500 mb-4">{exportError}</p>
            )}

            {/* Self-contained export target (no external maps/lazy assets) */}
            <div className="flex justify-center">
              <div
                ref={posterRef}
                className="w-full max-w-[540px] rounded-3xl border overflow-hidden p-7 sm:p-8 transition-colors"
                style={{
                  backgroundColor: posterDark ? '#0d1117' : '#ffffff',
                  borderColor: posterDark ? '#30363d' : '#d0d7de',
                  color: posterDark ? '#e6edf3' : '#1f2328',
                }}
              >
                {/* Poster header */}
                <div className="flex items-start justify-between gap-4 pb-6 border-b" style={{ borderColor: posterDark ? '#30363d' : '#e5e7eb' }}>
                  <div>
                    <p className="text-xs font-bold tracking-[0.22em] uppercase" style={{ color: '#a855f7' }}>
                      {siteMetadata.siteTitle} · {summary.year}
                    </p>
                    <h3 className="text-3xl font-black tracking-tight mt-1">
                      {zh ? `${summary.year} 年度运动志` : `${summary.year} Year in Review`}
                    </h3>
                  </div>
                  <span
                    className="shrink-0 text-[11px] font-semibold px-2.5 py-1 rounded-full"
                    style={{
                      backgroundColor: posterDark ? 'rgba(168,85,247,0.18)' : 'rgba(168,85,247,0.12)',
                      color: posterDark ? '#d8b4fe' : '#7e22ce',
                    }}
                  >
                    {persona.title}
                  </span>
                </div>

                {/* 4 core stats */}
                <div className="grid grid-cols-2 gap-4 py-6">
                  <div>
                    <p className="text-[11px]" style={{ color: posterDark ? '#8b949e' : '#656d76' }}>
                      {zh ? '总距离' : 'Distance'}
                    </p>
                    <p className="text-3xl font-black font-mono mt-0.5">
                      {summary.totals.distanceKm}
                      <span className="text-xs font-normal ml-1 opacity-70">km</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px]" style={{ color: posterDark ? '#8b949e' : '#656d76' }}>
                      {zh ? '总爬升' : 'Elevation'}
                    </p>
                    <p className="text-3xl font-black font-mono mt-0.5">
                      {summary.totals.elevationGainM.toLocaleString()}
                      <span className="text-xs font-normal ml-1 opacity-70">m</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px]" style={{ color: posterDark ? '#8b949e' : '#656d76' }}>
                      {zh ? '总时长' : 'Time'}
                    </p>
                    <p className="text-2xl font-bold font-mono mt-0.5">
                      {summary.totals.durationHours}
                      <span className="text-xs font-normal ml-1 opacity-70">h</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px]" style={{ color: posterDark ? '#8b949e' : '#656d76' }}>
                      {zh ? '出发次数 / 珠峰' : 'Sessions / Everest'}
                    </p>
                    <p className="text-2xl font-bold font-mono mt-0.5">
                      {summary.totals.count}
                      <span className="text-xs font-normal ml-1.5 opacity-70">
                        · {summary.totals.everestMultiple.toFixed(1)}×
                      </span>
                    </p>
                  </div>
                </div>

                {/* Top 6 GPS tracks 3x2 grid */}
                {posterTracks.length > 0 && (
                  <div className="grid grid-cols-3 gap-2.5 pb-6">
                    {posterTracks.map((act) => {
                      const pts = renderTrackSVG(act.summary_polyline!, 96)
                      if (!pts) return null
                      const color = SPORT_COLORS[getSportCategory(act.type)]
                      return (
                        <div
                          key={act.run_id}
                          className="rounded-xl px-2 py-2.5 flex flex-col items-center justify-center border text-center min-w-0"
                          style={{
                            backgroundColor: posterDark ? '#161b22' : '#f6f8fa',
                            borderColor: posterDark ? '#30363d' : '#e5e7eb',
                          }}
                        >
                          <svg viewBox="0 0 96 96" className="w-14 h-14 shrink-0">
                            <polyline
                              points={pts}
                              fill="none"
                              stroke={color}
                              strokeWidth="3.2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                          <span className="text-[11px] font-semibold leading-tight mt-1.5 w-full truncate">
                            {getActivityDisplayTitle(act, locale)}
                          </span>
                          <span
                            className="text-[10px] font-mono mt-0.5 whitespace-nowrap"
                            style={{ color: posterDark ? '#8b949e' : '#656d76' }}
                          >
                            {(act.distance / 1000).toFixed(1)} km
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}

                {/* Sport mix bar */}
                <div className="pb-5">
                  <div
                    className="h-2 rounded-full overflow-hidden flex gap-0.5 mb-2.5"
                    style={{ backgroundColor: posterDark ? '#161b22' : '#f6f8fa' }}
                  >
                    {summary.sportBreakdown.map((item) => (
                      <div
                        key={item.category}
                        style={{
                          width: `${Math.max(item.distanceShare * 100, 3)}%`,
                          backgroundColor: SPORT_COLORS[item.category],
                        }}
                      />
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-mono opacity-80">
                    {summary.sportBreakdown.map((item) => (
                      <span key={item.category} className="inline-flex items-center gap-1">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: SPORT_COLORS[item.category] }}
                        />
                        {SPORT_LABELS[locale][item.category]}{' '}
                        {item.distanceKm > 0 ? `${item.distanceKm}km` : `${item.durationHours}h`}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Shanghai Signature Landmarks strip */}
                {(summary.landmarks.sanlin.laps > 0 || summary.landmarks.shuangzi.summits > 0) && (
                  <div className="grid grid-cols-2 gap-2.5 pb-5">
                    {summary.landmarks.sanlin.laps > 0 && (
                      <div
                        className="rounded-xl px-3.5 py-2.5 border"
                        style={{
                          backgroundColor: posterDark ? '#161b22' : '#f6f8fa',
                          borderColor: posterDark ? '#30363d' : '#e5e7eb',
                        }}
                      >
                        <p
                          className="text-[10px] font-medium whitespace-nowrap"
                          style={{ color: posterDark ? '#8b949e' : '#656d76' }}
                        >
                          {zh ? '三林体育中心运动场' : 'Sanlin Sports Field'}
                        </p>
                        <p className="text-lg font-black font-mono mt-0.5 leading-tight whitespace-nowrap" style={{ color: '#f97316' }}>
                          {summary.landmarks.sanlin.laps}
                          <span
                            className="text-[11px] font-semibold ml-1"
                            style={{ color: posterDark ? '#e6edf3' : '#1f2328' }}
                          >
                            {zh ? '圈' : 'laps'}
                          </span>
                        </p>
                        <p
                          className="text-[10px] font-mono mt-0.5 whitespace-nowrap"
                          style={{ color: posterDark ? '#8b949e' : '#656d76' }}
                        >
                          {summary.landmarks.sanlin.runs}
                          {zh ? '次' : '×'} · {summary.landmarks.sanlin.distanceKm}km
                        </p>
                      </div>
                    )}
                    {summary.landmarks.shuangzi.summits > 0 && (
                      <div
                        className="rounded-xl px-3.5 py-2.5 border"
                        style={{
                          backgroundColor: posterDark ? '#161b22' : '#f6f8fa',
                          borderColor: posterDark ? '#30363d' : '#e5e7eb',
                        }}
                      >
                        <p
                          className="text-[10px] font-medium whitespace-nowrap"
                          style={{ color: posterDark ? '#8b949e' : '#656d76' }}
                        >
                          {zh ? '双子山登顶' : 'Twin Hills Summits'}
                        </p>
                        <p className="text-lg font-black font-mono mt-0.5 leading-tight whitespace-nowrap" style={{ color: '#22c55e' }}>
                          {summary.landmarks.shuangzi.summits}
                          <span
                            className="text-[11px] font-semibold ml-1"
                            style={{ color: posterDark ? '#e6edf3' : '#1f2328' }}
                          >
                            {zh ? '次' : '×'}
                          </span>
                        </p>
                        <p
                          className="text-[10px] font-mono mt-0.5 whitespace-nowrap"
                          style={{ color: posterDark ? '#8b949e' : '#656d76' }}
                        >
                          {zh ? '48m主峰' : '48m peak'} · +{summary.landmarks.shuangzi.elevationGainM.toLocaleString()}m
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Countries row */}
                {summary.footprints.countries.length > 0 && (
                  <div className="flex flex-wrap gap-2 pb-5">
                    {summary.footprints.countries.map((c) => (
                      <span
                        key={c.code}
                        className="inline-flex items-center gap-1 whitespace-nowrap leading-none text-xs px-2.5 py-1 rounded-full border"
                        style={{
                          borderColor: posterDark ? '#30363d' : '#d0d7de',
                          backgroundColor: posterDark ? '#161b22' : '#f6f8fa',
                        }}
                      >
                        <span>{c.flag}</span>
                        <span>{getCountryName(c.code, locale)}</span>
                      </span>
                    ))}
                  </div>
                )}

                {/* Footer */}
                <div
                  className="pt-4 border-t flex items-center justify-between gap-2"
                  style={{ borderColor: posterDark ? '#30363d' : '#e5e7eb' }}
                >
                  <div className="flex items-center gap-2">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 32 32"
                      fill="none"
                      className="w-7 h-7 shrink-0"
                      aria-hidden="true"
                    >
                      <circle cx="16" cy="16" r="16" fill="#a855f7" />
                      <circle cx="20" cy="7.5" r="2.2" fill="white" />
                      <line x1="19" y1="9.5" x2="16" y2="16" stroke="white" strokeWidth="2" strokeLinecap="round" />
                      <line x1="18.5" y1="11.5" x2="22.5" y2="14" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
                      <line x1="17.5" y1="12.5" x2="13.5" y2="11" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
                      <line x1="16" y1="16" x2="19.5" y2="21" stroke="white" strokeWidth="2" strokeLinecap="round" />
                      <line x1="19.5" y1="21" x2="22.5" y2="23.5" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
                      <line x1="16" y1="16" x2="13" y2="21" stroke="white" strokeWidth="2" strokeLinecap="round" />
                      <line x1="13" y1="21" x2="10" y2="19" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
                      <line x1="6" y1="14" x2="10" y2="14" stroke="white" strokeWidth="1.5" strokeLinecap="round" opacity="0.6" />
                      <line x1="5" y1="17" x2="9" y2="17" stroke="white" strokeWidth="1.5" strokeLinecap="round" opacity="0.4" />
                      <line x1="6.5" y1="20" x2="10" y2="20" stroke="white" strokeWidth="1.5" strokeLinecap="round" opacity="0.25" />
                    </svg>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-xs font-semibold">{siteMetadata.siteTitle}</span>
                      <span className="text-[10px]" style={{ color: posterDark ? '#8b949e' : '#656d76' }}>
                        {siteMetadata.siteUrl}
                      </span>
                    </div>
                  </div>
                  <span className="text-[11px]" style={{ color: posterDark ? '#8b949e' : '#656d76' }}>
                    {zh ? '记录每一次出发。' : 'Every departure counts.'}
                  </span>
                </div>
              </div>
            </div>
          </section>
        </>
      )}
    </main>
  )
}
