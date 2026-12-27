import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildUsageView,
  findQuota,
  moneyToNumber,
  roundMoney,
  staleView,
  summarizeBilling,
  summarizeTokens,
  usagePillVisible,
  utcMonthRange,
} from '../src/usage.js'

const account = {
  id: 'acct', displayName: '', state: 'READY', suspendState: 'UNSUSPENDED',
  ratelimitTier: 1, productivityOnly: true,
}

const quotas = [
  { name: 'accounts/acct/quotas/monthly-spend-usd', shortName: 'monthly-spend-usd', value: 100, maxValue: 100, usage: 12.5 },
  { name: 'accounts/acct/quotas/serverless-inference-rpm', shortName: 'serverless-inference-rpm', value: 1200, maxValue: 1200, usage: 30 },
  { name: 'accounts/acct/quotas/global--h100-count', shortName: 'global--h100-count', value: 16, maxValue: 16, usage: 0 },
  { name: 'accounts/acct/quotas/watermark-detection-rpm', shortName: 'watermark-detection-rpm', value: 60, maxValue: 60, usage: 0 },
]

test('utcMonthRange starts at the UTC month and ends at the next UTC day', () => {
  const range = utcMonthRange(new Date('2026-12-27T17:06:48+08:00'))
  assert.deepEqual(range, {
    startTime: '2026-12-01T00:00:00.000Z',
    endTime: '2026-12-28T00:00:00.000Z',
    timezone: 'UTC',
  })
  const lastDay = utcMonthRange(new Date('2026-12-31T23:59:00Z'))
  assert.equal(lastDay.endTime, '2027-01-01T00:00:00.000Z')
  const feb = utcMonthRange(new Date('2028-02-10T12:00:00Z'))
  assert.equal(feb.endTime, '2028-02-11T00:00:00.000Z')
})

test('moneyToNumber handles units and nanos', () => {
  assert.equal(moneyToNumber({ currencyCode: 'USD', units: '12', nanos: 500_000_000 }), 12.5)
  assert.equal(moneyToNumber({ currencyCode: 'USD', units: '0', nanos: 250_000_000 }), 0.25)
  assert.equal(moneyToNumber(null), 0)
  assert.equal(moneyToNumber({ units: 'oops', nanos: 'bad' }), 0)
  assert.equal(roundMoney(12.345678901), 12.345679)
})

test('summarizeBilling totals line items by series', () => {
  const result = summarizeBilling([
    { series: 'SERVERLESS', totalCost: { currencyCode: 'USD', units: '2', nanos: 500_000_000 } },
    { series: 'SERVERLESS', totalCost: { currencyCode: 'USD', units: '1', nanos: 0 } },
    { series: 'DEDICATED_DEPLOYMENT', totalCost: { currencyCode: 'USD', units: '4', nanos: 0 } },
    { series: 'TRAINING', totalCost: { currencyCode: 'USD', units: '0', nanos: 100_000_000 } },
    { totalCost: { currencyCode: 'USD', units: '0', nanos: 0 } },
  ])
  assert.equal(result.total, 7.6)
  assert.equal(result.currency, 'USD')
  assert.deepEqual(result.bySeries, { serverless: 3.5, dedicated: 4, training: 0.1, unspecified: 0 })
})

test('summarizeTokens sums string counts and groups by model', () => {
  const result = summarizeTokens([
    { promptTokens: '100', completionTokens: '20', cachedPromptTokens: '40', uncachedPromptTokens: '60', group: { model_name: 'models/a' } },
    { promptTokens: '50', completionTokens: '5', cachedPromptTokens: '0', uncachedPromptTokens: '50', group: { model_name: 'models/a' } },
    { promptTokens: '10', completionTokens: '30', group: { model_name: 'models/b' } },
  ])
  assert.equal(result.promptTokens, 160)
  assert.equal(result.completionTokens, 55)
  assert.equal(result.cachedPromptTokens, 40)
  assert.equal(result.uncachedPromptTokens, 110)
  assert.equal(result.totalTokens, 215)
  assert.deepEqual(result.models.map((row) => row.model), ['models/a', 'models/b'])
  assert.equal(result.models[0].totalTokens, 175)
})

test('buildUsageView highlights spend, RPM, tokens, and all quotas', () => {
  const view = buildUsageView({
    account,
    quotas,
    summary: { lineItems: [{ series: 'SERVERLESS', totalCost: { currencyCode: 'USD', units: '12', nanos: 400_000_000 } }] },
    billingUsage: { serverlessCosts: [{ promptTokens: '1000', completionTokens: '250', group: { model_name: 'models/a' } }] },
    period: { startTime: '2026-12-01T00:00:00.000Z', endTime: '2026-12-28T00:00:00.000Z', timezone: 'UTC' },
    fetchedAt: '2026-12-27T09:00:00.000Z',
  })
  assert.equal(view.spend.used, 12.5)
  assert.equal(view.spend.limit, 100)
  assert.equal(view.spend.percent, 12.5)
  assert.equal(view.spend.billed, 12.4)
  assert.equal(view.spend.bySeries.serverless, 12.4)
  assert.equal(view.rpm.used, 30)
  assert.equal(view.rpm.limit, 1200)
  assert.equal(view.rpm.percent, 2.5)
  assert.equal(view.tokens.totalTokens, 1250)
  assert.equal(view.tokens.models[0].model, 'models/a')
  assert.equal(view.quotas.length, 4)
  assert.deepEqual(view.quotas.map((row) => row.category), ['spend', 'rate', 'gpu', 'rate'])
  assert.equal(view.quotas[2].percent, 0)
  assert.equal(view.warnings.length, 0)
  assert.equal(view.partial, false)
  assert.equal(view.cached, false)
})

test('buildUsageView keeps usable data when billing or usage fails', () => {
  const view = buildUsageView({
    account,
    quotas,
    period: { startTime: 'a', endTime: 'b', timezone: 'UTC' },
    errors: { summary: 'HTTP 503', usage: 'HTTP 429' },
  })
  assert.equal(view.spend.used, 12.5)
  assert.equal(view.spend.billed, null)
  assert.equal(view.tokens, null)
  assert.equal(view.partial, true)
  assert.equal(view.warnings.length, 2)
  assert.match(view.warnings[0], /Billing summary unavailable: HTTP 503/)
  assert.match(view.warnings[1], /Token usage unavailable: HTTP 429/)
})

test('buildUsageView handles no quota and empty billing without throwing', () => {
  const view = buildUsageView({
    account: { ...account, suspendState: 'CREDIT_DEPLETED', state: 'READY' },
    quotas: [],
    summary: { lineItems: [] },
    billingUsage: { serverlessCosts: [] },
    period: { startTime: 'a', endTime: 'b', timezone: 'UTC' },
  })
  assert.equal(view.spend.source, 'billing-summary')
  assert.equal(view.spend.used, 0)
  assert.equal(view.spend.limit, null)
  assert.equal(view.rpm, null)
  assert.equal(view.tokens.totalTokens, 0)
  assert.deepEqual(view.tokens.models, [])
  assert.match(view.warnings[0], /CREDIT_DEPLETED/)
})

test('usagePillVisible implements auto, always, and off', () => {
  assert.equal(usagePillVisible({ connected: true, providerId: 'fireworks', currentProvider: 'fireworks' }), true)
  assert.equal(usagePillVisible({ connected: true, providerId: 'fireworks', currentProvider: 'other' }), false)
  assert.equal(usagePillVisible({ mode: 'always', connected: true, providerId: 'fireworks', currentProvider: 'other' }), true)
  assert.equal(usagePillVisible({ mode: 'off', connected: true, providerId: 'fireworks', currentProvider: 'fireworks' }), false)
  assert.equal(usagePillVisible({ mode: 'always', connected: false, providerId: 'fireworks', currentProvider: 'fireworks' }), false)
})

test('findQuota and staleView behave defensively', () => {
  assert.equal(findQuota(quotas, 'serverless-inference-rpm').value, 1200)
  assert.equal(findQuota(undefined, 'x'), undefined)
  const previous = { spend: { used: 1 }, warnings: ['old'] }
  const stale = staleView(previous, 'refresh failed', '2026-12-27T09:10:00.000Z')
  assert.equal(stale.spend.used, 1)
  assert.equal(stale.stale, true)
  assert.deepEqual(stale.warnings, ['old', 'refresh failed'])
  assert.equal(stale.staleSince, '2026-12-27T09:10:00.000Z')
})
