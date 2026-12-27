import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildUsageView,
  buildSubscriptionView,
  findQuota,
  moneyToNumber,
  planTierLabel,
  roundMoney,
  staleView,
  summarizeBilling,
  summarizeTokens,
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

test('planTierLabel maps known tiers and leaves unknown tiers verbatim', () => {
  assert.equal(planTierLabel('PRO'), 'Pro')
  assert.equal(planTierLabel('max'), 'Max')
  assert.equal(planTierLabel('ULTRA'), 'Ultra')
  assert.equal(planTierLabel('TEAMS'), 'Team')
  assert.equal(planTierLabel('ENTERPRISE'), 'Enterprise')
  assert.equal(planTierLabel('CUSTOM'), 'CUSTOM')
  assert.equal(planTierLabel(undefined), '')
})

test('buildSubscriptionView exposes monthly and session percentages and overage state', () => {
  const view = buildSubscriptionView(
    {
      tier: 'PRO', level: 'STANDARD', state: 'ACTIVE', overageEnabled: true,
      currentPeriodStartTime: '2026-12-27T00:00:00Z', currentPeriodEndTime: '2027-01-27T00:00:00Z',
    },
    {
      monthly: { usedPercent: 2.9, startTime: '2026-12-27T00:00:00Z', endTime: '2027-01-27T00:00:00Z' },
      rollingWindow: { usedPercent: 14.5, startTime: '2026-12-27T08:32:16Z', endTime: '2026-12-27T13:32:16Z' },
      overageStatus: 'OVERAGE_STATUS_ACTIVE',
    },
  )
  assert.equal(view.tier, 'PRO')
  assert.equal(view.tierLabel, 'Pro')
  assert.equal(view.active, true)
  assert.equal(view.periodStart, '2026-12-27T00:00:00Z')
  assert.equal(view.periodEnd, '2027-01-27T00:00:00Z')
  assert.equal(view.overageEnabled, true)
  assert.equal(view.overageStatus, 'OVERAGE_STATUS_ACTIVE')
  assert.equal(view.monthly.usedPercent, 2.9)
  assert.equal(view.monthly.remainingPercent, 97.1)
  assert.equal(view.session.usedPercent, 14.5)
  assert.equal(view.session.endTime, '2026-12-27T13:32:16Z')
  assert.equal(view.usageAvailable, true)
})

test('buildSubscriptionView handles no session and missing usage', () => {
  const plan = { tier: 'PRO', state: 'ACTIVE', currentPeriodStartTime: 'a', currentPeriodEndTime: 'b' }
  const noSession = buildSubscriptionView(plan, { monthly: { usedPercent: 0 }, rollingWindow: null })
  assert.equal(noSession.session, null)
  assert.equal(noSession.monthly.usedPercent, 0)
  assert.equal(noSession.usageAvailable, true)
  const noUsage = buildSubscriptionView(plan, null)
  assert.equal(noUsage.usageAvailable, false)
  assert.equal(noUsage.monthly, null)
  assert.equal(noUsage.session, null)
  assert.equal(buildSubscriptionView(null, null), null)
  const unknownOverage = buildSubscriptionView({ tier: 'PRO', state: 'ACTIVE' }, null)
  assert.equal(unknownOverage.overageEnabled, null)
  assert.equal(unknownOverage.overageStatus, 'OVERAGE_STATUS_UNSPECIFIED')
})

test('buildUsageView prefers an active Nexus plan over pay-as-you-go and suppresses the credit-depleted warning', () => {
  const view = buildUsageView({
    account: { ...account, suspendState: 'CREDIT_DEPLETED' },
    quotas,
    summary: { lineItems: [] },
    billingUsage: { serverlessCosts: [] },
    plan: { tier: 'PRO', state: 'ACTIVE', currentPeriodStartTime: '2026-12-27T00:00:00Z', currentPeriodEndTime: '2027-01-27T00:00:00Z', overageEnabled: true },
    planUsage: {
      monthly: { usedPercent: 2.9, startTime: '2026-12-27T00:00:00Z', endTime: '2027-01-27T00:00:00Z' },
      rollingWindow: { usedPercent: 14.5, startTime: '2026-12-27T08:32:16Z', endTime: '2026-12-27T13:32:16Z' },
      overageStatus: 'OVERAGE_STATUS_ACTIVE',
    },
    period: { startTime: '2026-12-01T00:00:00Z', endTime: '2026-12-28T00:00:00Z', timezone: 'UTC' },
  })
  assert.equal(view.mode, 'subscription')
  assert.equal(view.subscription.tierLabel, 'Pro')
  assert.equal(view.subscription.monthly.usedPercent, 2.9)
  assert.equal(view.subscription.session.usedPercent, 14.5)
  assert.equal(view.subscription.overageStatus, 'OVERAGE_STATUS_ACTIVE')
  assert.equal(view.warnings.length, 0)
  assert.equal(view.spend.used, 12.5)
  assert.equal(view.tokens.totalTokens, 0)
})

test('buildUsageView keeps pay-as-you-go mode and warnings when no Nexus plan exists', () => {
  const view = buildUsageView({
    account: { ...account, suspendState: 'CREDIT_DEPLETED' },
    quotas,
    summary: { lineItems: [] },
    billingUsage: { serverlessCosts: [] },
    plan: null,
    period: { startTime: '2026-12-01T00:00:00Z', endTime: '2026-12-28T00:00:00Z', timezone: 'UTC' },
  })
  assert.equal(view.mode, 'payg')
  assert.equal(view.subscription, null)
  assert.equal(view.warnings.length, 1)
  assert.match(view.warnings[0], /CREDIT_DEPLETED/)
})

test('buildUsageView reports a plan without usage and keeps plan errors readable', () => {
  const view = buildUsageView({
    account,
    quotas,
    plan: { tier: 'PRO', state: 'ACTIVE', currentPeriodStartTime: 'a', currentPeriodEndTime: 'b' },
    planUsage: null,
    period: { startTime: 'a', endTime: 'b', timezone: 'UTC' },
    errors: { planUsage: 'HTTP 503' },
  })
  assert.equal(view.mode, 'subscription')
  assert.equal(view.subscription.usageAvailable, false)
  assert.equal(view.subscription.monthly, null)
  assert.match(view.warnings[0], /Nexus plan usage unavailable: HTTP 503/)
  assert.equal(view.partial, true)
})
