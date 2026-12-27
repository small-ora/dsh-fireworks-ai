/**
 * Pure normalization of Fireworks quota, billing, and token-usage responses.
 *
 * The Host fetches raw API payloads; this module turns them into the single
 * bounded view both the Settings page and the composer pill render. Keeping
 * the arithmetic here makes the contract testable without Cordis or a browser.
 */

/** Quota resource names the UI highlights first. */
export const SPEND_QUOTA = 'monthly-spend-usd'
export const RPM_QUOTA = 'serverless-inference-rpm'

const SERIES_KEYS = {
  SERVERLESS: 'serverless',
  DEDICATED_DEPLOYMENT: 'dedicated',
  TRAINING: 'training',
  USAGE_TYPE_UNSPECIFIED: 'unspecified',
}

function asNumber(value) {
  const number = Number(value)
  return Number.isFinite(number) ? number : 0
}

/** Convert protobuf-style `typeMoney` (`{ units, nanos, currencyCode }`) into a number. */
export function moneyToNumber(money) {
  if (money === null || typeof money !== 'object') return 0
  const units = asNumber(money.units)
  const nanos = asNumber(money.nanos)
  return units + nanos / 1_000_000_000
}

/** Currency code from a money value, defaulting to USD. */
export function moneyCurrency(money) {
  return money !== null && typeof money === 'object' && typeof money.currencyCode === 'string' && money.currencyCode.length > 0
    ? money.currencyCode
    : 'USD'
}

/**
 * The inclusive-start / exclusive-end UTC range for the current calendar month.
 * The end is capped at the start of tomorrow so a query does not ask for future
 * buckets, while still including today's partial aggregation.
 * @param {Date} [now]
 */
export function utcMonthRange(now = new Date()) {
  const year = now.getUTCFullYear()
  const month = now.getUTCMonth()
  const start = Date.UTC(year, month, 1)
  const nextMonth = Date.UTC(year, month + 1, 1)
  const tomorrow = Date.UTC(year, month, now.getUTCDate() + 1)
  const end = Math.min(nextMonth, tomorrow)
  return {
    startTime: new Date(start).toISOString(),
    endTime: new Date(end).toISOString(),
    timezone: 'UTC',
  }
}

/**
 * Sum rated billing line items and group them by product series.
 * @param {Array<Record<string, unknown>>} lineItems
 */
export function summarizeBilling(lineItems) {
  const bySeries = { serverless: 0, dedicated: 0, training: 0, unspecified: 0 }
  let total = 0
  let currency = 'USD'
  for (const item of Array.isArray(lineItems) ? lineItems : []) {
    if (item === null || typeof item !== 'object') continue
    const amount = moneyToNumber(item.totalCost)
    total += amount
    currency = moneyCurrency(item.totalCost) || currency
    const key = SERIES_KEYS[String(item.series ?? '')] ?? 'unspecified'
    bySeries[key] += amount
  }
  return {
    total: roundMoney(total),
    currency,
    bySeries: Object.fromEntries(Object.entries(bySeries).map(([key, value]) => [key, roundMoney(value)])),
  }
}

/** Round a USD amount to the precision Fireworks displays. */
export function roundMoney(value) {
  return Math.round(asNumber(value) * 1_000_000) / 1_000_000
}

/**
 * Sum serverless token rows and produce a per-model breakdown.
 * Fireworks returns int64 token counts as JSON strings.
 * @param {Array<Record<string, unknown>>} rows
 */
export function summarizeTokens(rows) {
  const models = new Map()
  const totals = { promptTokens: 0, completionTokens: 0, cachedPromptTokens: 0, uncachedPromptTokens: 0 }
  for (const row of Array.isArray(rows) ? rows : []) {
    if (row === null || typeof row !== 'object') continue
    const prompt = asNumber(row.promptTokens)
    const completion = asNumber(row.completionTokens)
    const cached = asNumber(row.cachedPromptTokens)
    const uncached = asNumber(row.uncachedPromptTokens)
    totals.promptTokens += prompt
    totals.completionTokens += completion
    totals.cachedPromptTokens += cached
    totals.uncachedPromptTokens += uncached
    const group = row.group !== null && typeof row.group === 'object' ? row.group : {}
    const model = String(group.model_name ?? row.modelName ?? 'unknown')
    const current = models.get(model) ?? { model, promptTokens: 0, completionTokens: 0, cachedPromptTokens: 0, uncachedPromptTokens: 0 }
    current.promptTokens += prompt
    current.completionTokens += completion
    current.cachedPromptTokens += cached
    current.uncachedPromptTokens += uncached
    models.set(model, current)
  }
  const breakdown = [...models.values()]
    .map((row) => ({ ...row, totalTokens: row.promptTokens + row.completionTokens }))
    .sort((left, right) => right.totalTokens - left.totalTokens || left.model.localeCompare(right.model))
  return {
    ...totals,
    totalTokens: totals.promptTokens + totals.completionTokens,
    models: breakdown,
  }
}

/** Find one quota by its short resource name. */
export function findQuota(quotas, shortName) {
  return (Array.isArray(quotas) ? quotas : []).find((quota) => quota.shortName === shortName)
}

function limitView(quota) {
  if (quota === undefined) return null
  const limit = quota.value
  const used = quota.usage
  return {
    used,
    limit,
    maxLimit: quota.maxValue,
    percent: limit > 0 ? Math.round((used / limit) * 1_000_000) / 10_000 : null,
  }
}

function classifyQuota(shortName) {
  if (shortName === SPEND_QUOTA) return 'spend'
  if (shortName === RPM_QUOTA || shortName.endsWith('-rpm')) return 'rate'
  if (shortName.includes('-count')) return 'gpu'
  return 'other'
}

function accountWarnings(account, { hasActivePlan = false } = {}) {
  const warnings = []
  if (account?.suspendState !== undefined && account.suspendState !== '' && account.suspendState !== 'UNSUSPENDED') {
    // A Nexus Pro/Team/Enterprise plan can serve included usage while the
    // platform pay-as-you-go balance is empty. Do not present the platform
    // credit state as a blocker when an active plan exists; the plan's own
    // overage status is shown instead.
    if (!(hasActivePlan && account.suspendState === 'CREDIT_DEPLETED')) {
      warnings.push(`Fireworks reports account state ${account.suspendState}. Inference may be paused until billing or limits are resolved.`)
    }
  }
  if (account?.state !== undefined && account.state !== '' && account.state !== 'READY') {
    warnings.push(`Fireworks reports account lifecycle state ${account.state}.`)
  }
  return warnings
}

const PLAN_TIER_LABELS = {
  PRO: 'Pro',
  MAX: 'Max',
  ULTRA: 'Ultra',
  TEAM: 'Team',
  TEAMS: 'Team',
  ENTERPRISE: 'Enterprise',
}

/** Human-facing plan tier name; unknown tiers are returned verbatim. */
export function planTierLabel(tier) {
  const key = String(tier ?? '').toUpperCase()
  return PLAN_TIER_LABELS[key] ?? String(tier ?? '')
}

function percentWindow(window) {
  if (window === null || window === undefined) return null
  const usedPercent = Number(window.usedPercent)
  if (!Number.isFinite(usedPercent)) return null
  return {
    usedPercent,
    remainingPercent: Math.round(Math.max(0, 100 - usedPercent) * 10) / 10,
    startTime: typeof window.startTime === 'string' ? window.startTime : '',
    endTime: typeof window.endTime === 'string' ? window.endTime : '',
  }
}

/**
 * Build the Nexus subscription view. The plan's included usage is percentage
 * based; the API reports percentages only, so no dollar total is invented.
 * @param {Record<string, unknown> | null | undefined} plan
 * @param {Record<string, unknown> | null | undefined} usage
 */
export function buildSubscriptionView(plan, usage) {
  if (plan === null || plan === undefined || typeof plan !== 'object') return null
  const tier = typeof plan.tier === 'string' ? plan.tier : ''
  if (tier.length === 0) return null
  return {
    tier,
    tierLabel: planTierLabel(tier),
    level: typeof plan.level === 'string' ? plan.level : '',
    state: typeof plan.state === 'string' ? plan.state : '',
    active: plan.state === 'ACTIVE',
    periodStart: typeof plan.currentPeriodStartTime === 'string' && plan.currentPeriodStartTime.length > 0
      ? plan.currentPeriodStartTime
      : (typeof plan.startTime === 'string' ? plan.startTime : ''),
    periodEnd: typeof plan.currentPeriodEndTime === 'string' && plan.currentPeriodEndTime.length > 0
      ? plan.currentPeriodEndTime
      : (typeof plan.endTime === 'string' ? plan.endTime : ''),
    overageEnabled: plan.overageEnabled === true ? true : plan.overageEnabled === false ? false : null,
    overageStatus: typeof usage?.overageStatus === 'string' ? usage.overageStatus : 'OVERAGE_STATUS_UNSPECIFIED',
    monthly: percentWindow(usage?.monthly),
    session: percentWindow(usage?.rollingWindow),
    usageAvailable: usage !== null && usage !== undefined,
  }
}

/**
 * Build the Settings/pill view from raw API payloads.
 * @param {{
 *   account: Record<string, unknown>,
 *   quotas: Array<Record<string, unknown>>,
 *   summary?: { lineItems?: Array<Record<string, unknown>> },
 *   billingUsage?: { serverlessCosts?: Array<Record<string, unknown>> },
 *   plan?: Record<string, unknown> | null,
 *   planUsage?: Record<string, unknown> | null,
 *   period: { startTime: string, endTime: string, timezone: string },
 *   fetchedAt?: string,
 *   cached?: boolean,
 *   errors?: { summary?: string, usage?: string, quotas?: string, plan?: string, planUsage?: string },
 * }} input
 */
export function buildUsageView(input) {
  const { account, quotas = [], summary, billingUsage, plan, planUsage, period, fetchedAt = new Date().toISOString(), cached = false, errors = {} } = input
  const subscription = buildSubscriptionView(plan, planUsage)
  const warnings = [...accountWarnings(account, { hasActivePlan: subscription?.active === true })]
  if (typeof errors.summary === 'string' && errors.summary.length > 0) warnings.push(`Billing summary unavailable: ${errors.summary}`)
  if (typeof errors.usage === 'string' && errors.usage.length > 0) warnings.push(`Token usage unavailable: ${errors.usage}`)
  if (typeof errors.quotas === 'string' && errors.quotas.length > 0) warnings.push(`Quota list unavailable: ${errors.quotas}`)
  if (typeof errors.plan === 'string' && errors.plan.length > 0) warnings.push(`Nexus plan unavailable: ${errors.plan}`)
  if (typeof errors.planUsage === 'string' && errors.planUsage.length > 0) warnings.push(`Nexus plan usage unavailable: ${errors.planUsage}`)

  const spendQuota = findQuota(quotas, SPEND_QUOTA)
  const rpmQuota = findQuota(quotas, RPM_QUOTA)
  const billed = summary === undefined ? null : summarizeBilling(summary.lineItems ?? [])
  const tokens = billingUsage === undefined ? null : summarizeTokens(billingUsage.serverlessCosts ?? [])
  const spendBase = limitView(spendQuota)

  const spend = spendBase === null
    ? billed === null ? null : { used: billed.total, limit: null, maxLimit: null, percent: null, source: 'billing-summary' }
    : {
      ...spendBase,
      // The quota usage is the value the spend cap enforces; rated billing is
      // shown beside it because aggregation can lag live traffic.
      source: 'quota',
      billed: billed?.total ?? null,
      currency: billed?.currency ?? 'USD',
      bySeries: billed?.bySeries ?? null,
    }

  const rows = quotas.map((quota) => ({
    name: quota.name,
    shortName: quota.shortName,
    category: classifyQuota(quota.shortName),
    value: quota.value,
    maxValue: quota.maxValue,
    usage: quota.usage,
    percent: quota.value > 0 ? Math.round((quota.usage / quota.value) * 1_000_000) / 10_000 : null,
  }))

  return {
    account: {
      id: account?.id ?? '',
      displayName: account?.displayName ?? '',
      state: account?.state ?? '',
      suspendState: account?.suspendState ?? '',
      ratelimitTier: asNumber(account?.ratelimitTier),
      productivityOnly: account?.productivityOnly === true,
    },
    period,
    mode: subscription === null ? 'payg' : 'subscription',
    subscription,
    spend,
    rpm: limitView(rpmQuota),
    tokens,
    quotas: rows,
    warnings,
    partial: typeof errors.summary === 'string' || typeof errors.usage === 'string' || typeof errors.quotas === 'string'
      || typeof errors.plan === 'string' || typeof errors.planUsage === 'string',
    fetchedAt,
    cached,
  }
}

/**
 * Combine a fresh view with a previous one when a refresh fails.
 * The caller decides whether the failure is retryable and whether the old
 * reading may be retained; this helper only marks it stale.
 */
export function staleView(previous, message, fetchedAt = new Date().toISOString()) {
  return {
    ...previous,
    warnings: [...(previous?.warnings ?? []), message],
    stale: true,
    staleSince: fetchedAt,
  }
}
