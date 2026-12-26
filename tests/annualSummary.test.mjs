import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { computeAnnualSummary, parseMovingTimeSeconds, countryCodeToFlag } from '../src/utils/annualSummary.ts'

const LONG_POLY = 'kpm`EmuezU?A?C?C?C?E?EAE?G?E?G?G?E'

function makeActivity(overrides = {}) {
  return {
    run_id: 1,
    name: 'Test Run',
    distance: 10000,
    moving_time: '0:50:00',
    type: 'Run',
    start_date: '2026-05-01T10:00:00Z',
    start_date_local: '2026-05-01T18:00:00',
    location_country: '上海市',
    country_codes: ['CN'],
    summary_polyline: LONG_POLY,
    average_heartrate: 152,
    average_speed: 3.33,
    elevation_gain: 50,
    source: 'COROS',
    streak: 1,
    ...overrides,
  }
}

test('parseMovingTimeSeconds handles H:MM:SS, MM:SS, and invalid values', () => {
  assert.equal(parseMovingTimeSeconds('1:02:03'), 3723)
  assert.equal(parseMovingTimeSeconds('45:10'), 2710)
  assert.equal(parseMovingTimeSeconds('76:10:50'), 274250)
  assert.equal(parseMovingTimeSeconds(''), 0)
})

test('countryCodeToFlag converts ISO alpha-2 codes to emoji flags', () => {
  assert.equal(countryCodeToFlag('CN'), '🇨🇳')
  assert.equal(countryCodeToFlag('CH'), '🇨🇭')
  assert.equal(countryCodeToFlag('invalid'), '')
})

test('empty year returns hasData false without NaN values', () => {
  const summary = computeAnnualSummary([], 2026, 2000)
  assert.equal(summary.hasData, false)
  assert.equal(summary.totals.count, 0)
  assert.equal(summary.totals.distanceKm, 0)
  assert.equal(summary.totals.everestMultiple, 0)
  assert.equal(summary.totals.goalPercent, 0)
  assert.equal(summary.comparison, null)
  assert.equal(summary.peakDistanceMonth, null)
  assert.equal(summary.peakCountMonth, null)
  assert.equal(summary.monthly.length, 12)
  assert.equal(summary.highlights.topMoments.length, 0)
})

test('totals, Everest multiple, active days, streak, and YoY handle zero prev safely', () => {
  const activities = [
    makeActivity({ run_id: 1, start_date_local: '2025-10-01T19:00:00', distance: 10000, elevation_gain: 0 }),
    makeActivity({ run_id: 2, start_date_local: '2026-01-01T06:30:00', distance: 5000, elevation_gain: 4424.43 }),
    makeActivity({ run_id: 3, start_date_local: '2026-01-02T19:00:00', distance: 10000, elevation_gain: 4424.43 }),
    makeActivity({ run_id: 4, start_date_local: '2026-01-03T19:30:00', distance: 5000, elevation_gain: 0 }),
    makeActivity({ run_id: 5, start_date_local: '2026-01-03T20:30:00', distance: 5000, elevation_gain: 0 }),
  ]

  const summary = computeAnnualSummary(activities, 2026, 100)
  assert.equal(summary.hasData, true)
  assert.equal(summary.totals.count, 4)
  assert.equal(summary.totals.distanceKm, 25)
  assert.equal(summary.totals.activeDays, 3)
  assert.equal(summary.totals.longestStreakDays, 3)
  assert.equal(summary.totals.everestMultiple, 1)
  assert.equal(summary.totals.goalPercent, 25)
  assert.ok(summary.comparison)
  assert.equal(summary.comparison.distancePct, 150)
  assert.equal(summary.comparison.elevationPct, null)
  assert.equal(summary.habits.dominantSlot, 'evening')
})

test('topMoments deduplicates an epic activity that wins both distance and elevation', () => {
  const epic = makeActivity({
    run_id: 10,
    type: 'Hike',
    name: 'Epic Loop',
    distance: 184000,
    moving_time: '76:10:50',
    elevation_gain: 10466,
    start_date_local: '2026-07-20T15:21:06',
    country_codes: ['CH', 'FR', 'IT'],
  })
  const run = makeActivity({
    run_id: 11,
    type: 'Run',
    distance: 10000,
    moving_time: '0:48:00',
    elevation_gain: 50,
    start_date_local: '2026-01-01T07:00:00',
  })
  const summary = computeAnnualSummary([epic, run], 2026)
  const ids = summary.highlights.topMoments.map((m) => m.activity.run_id)
  assert.equal(new Set(ids).size, ids.length)
  assert.equal(summary.highlights.topMoments[0].badge, 'peak_expedition')
  assert.equal(summary.highlights.topMoments[0].activity.run_id, 10)
})

test('real 2026 activities produce valid summary invariants', () => {
  const raw = JSON.parse(readFileSync(new URL('../src/static/activities.json', import.meta.url), 'utf8'))
  const summary = computeAnnualSummary(raw, 2026, 2500)
  assert.equal(summary.hasData, true)
  assert.ok(summary.totals.count > 0)
  assert.ok(summary.totals.distanceKm > 0)
  assert.ok(Number.isFinite(summary.totals.everestMultiple))
  assert.ok(summary.footprints.countries.length > 0)
  assert.ok(summary.highlights.topMoments.length > 0)
  const momentIds = summary.highlights.topMoments.map((m) => m.activity.run_id)
  assert.equal(new Set(momentIds).size, momentIds.length)
})
