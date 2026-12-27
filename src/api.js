/**
 * Minimal Fireworks REST client used by the Host half.
 *
 * The module is deliberately free of DSH and Cordis imports so it can be
 * unit-tested with a fake fetch and so no credential ever leaves this layer
 * through a logging or error path. The API key is only ever placed in the
 * Authorization header; it is never included in error messages or returned
 * values.
 */

export const FIREWORKS_ORIGIN = 'https://api.fireworks.ai'
export const FIREWORKS_INFERENCE_BASE = 'https://api.fireworks.ai/inference/v1'

/** Default per-request deadline; all calls are bounded. */
export const DEFAULT_TIMEOUT_MS = 15_000

/** Response cap for JSON metadata calls. */
export const DEFAULT_MAX_BYTES = 4 * 1024 * 1024

/** Keys are opaque bearer tokens; reject whitespace/control characters and absurd lengths. */
export function normalizeApiKey(value) {
  if (typeof value !== 'string') throw new FireworksApiError('invalid-input', 'Enter a Fireworks API key.')
  const key = value.trim()
  if (key.length < 8 || key.length > 512) {
    throw new FireworksApiError('invalid-input', 'A Fireworks API key must be between 8 and 512 characters.')
  }
  if (/[\s\u0000-\u001f\u007f]/.test(key)) {
    throw new FireworksApiError('invalid-input', 'A Fireworks API key must not contain spaces or control characters.')
  }
  return key
}

/** One failure category shared by Host Remote methods and tests. */
export class FireworksApiError extends Error {
  /**
   * @param {string} code stable machine-readable code
   * @param {string} message safe user-facing message (never contains the key)
   * @param {{ status?: number, retryable?: boolean, cause?: unknown, details?: Record<string, unknown> }} [options]
   */
  constructor(code, message, options = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause })
    this.name = 'FireworksApiError'
    this.code = code
    this.status = options.status
    this.retryable = options.retryable === true
    this.details = options.details ?? {}
  }
}

/** Remove a credential and control characters from text that may become a user-visible error. */
export function sanitizeText(value, secret) {
  let text = typeof value === 'string' ? value : String(value ?? '')
  if (typeof secret === 'string' && secret.length > 0) text = text.split(secret).join('[redacted]')
  text = text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
  return text.length > 240 ? `${text.slice(0, 237)}...` : text
}

/** Read a response body with a hard byte cap. */
async function readLimitedBody(response, maxBytes) {
  const declared = Number(response.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new FireworksApiError('response-too-large', `Fireworks response exceeded the ${maxBytes} byte limit.`, { retryable: false })
  }
  if (response.body === null || response.body === undefined) return ''
  const reader = response.body.getReader()
  const chunks = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel().catch(() => {})
        throw new FireworksApiError('response-too-large', `Fireworks response exceeded the ${maxBytes} byte limit.`, { retryable: false })
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  const merged = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder().decode(merged)
}

function errorForStatus(status, body, secret) {
  const snippet = sanitizeText(body, secret)
  const suffix = snippet.length > 0 && !snippet.startsWith('<') ? ` ${snippet}` : ''
  if (status === 401) {
    return new FireworksApiError('auth-failed', 'Fireworks rejected this API key (HTTP 401). Check the key and try again.', { status, retryable: false })
  }
  if (status === 403) {
    return new FireworksApiError('forbidden', 'Fireworks denied access (HTTP 403). Check the key permissions, account status, or network path.', { status, retryable: false })
  }
  if (status === 404) {
    return new FireworksApiError('not-found', `Fireworks resource was not found (HTTP 404).${suffix}`, { status, retryable: false })
  }
  if (status === 408) {
    return new FireworksApiError('timeout', 'Fireworks request timed out (HTTP 408).', { status, retryable: true })
  }
  if (status === 429) {
    return new FireworksApiError('rate-limited', 'Fireworks rate limit reached (HTTP 429). Wait a moment and retry.', { status, retryable: true })
  }
  if (status >= 500) {
    return new FireworksApiError('server-error', `Fireworks is temporarily unavailable (HTTP ${status}).`, { status, retryable: true })
  }
  return new FireworksApiError('api-error', `Fireworks request failed (HTTP ${status}).${suffix}`, { status, retryable: false })
}

function isAbortError(error, signal) {
  return signal?.aborted === true || error?.name === 'AbortError' || error?.code === 'ABORT_ERR'
}

function isTimeoutError(error) {
  return error?.name === 'TimeoutError' || error?.code === 'UND_ERR_CONNECT_TIMEOUT' || error?.code === 'ETIMEDOUT'
}

/**
 * One bounded request against the Fireworks API, returning the response and
 * its decoded text. Callers decide how to interpret the body.
 * @param {typeof fetch} fetchImpl
 * @param {string} url
 * @param {{ apiKey: string, method?: string, body?: unknown, signal?: AbortSignal, timeoutMs?: number, maxBytes?: number }} options
 */
async function requestRaw(fetchImpl, url, options) {
  const { apiKey, method = 'GET', body, signal, timeoutMs = DEFAULT_TIMEOUT_MS, maxBytes = DEFAULT_MAX_BYTES } = options
  const timeout = AbortSignal.timeout(timeoutMs)
  const combined = signal === undefined ? timeout : AbortSignal.any([signal, timeout])
  let response
  try {
    response = await fetchImpl(url, {
      method,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: combined,
      redirect: 'error',
    })
  } catch (error) {
    if (signal?.aborted) {
      throw new FireworksApiError('aborted', 'Fireworks request was cancelled.', { retryable: false, cause: error })
    }
    if (isTimeoutError(error) || timeout.aborted) {
      throw new FireworksApiError('timeout', 'Fireworks request timed out. Check the network and retry.', { retryable: true, cause: error })
    }
    if (isAbortError(error, signal)) {
      throw new FireworksApiError('aborted', 'Fireworks request was cancelled.', { retryable: false, cause: error })
    }
    throw new FireworksApiError('network', 'Could not reach Fireworks. Check the network and retry.', { retryable: true, cause: error })
  }

  let text
  try {
    text = await readLimitedBody(response, maxBytes)
  } catch (error) {
    if (error instanceof FireworksApiError) throw error
    throw new FireworksApiError('network', 'Could not read the Fireworks response.', { retryable: true, cause: error })
  }

  return { response, text }
}

/**
 * One JSON request against the Fireworks API.
 * @param {typeof fetch} fetchImpl
 * @param {string} url
 * @param {{ apiKey: string, method?: string, body?: unknown, signal?: AbortSignal, timeoutMs?: number, maxBytes?: number }} options
 */
async function requestJson(fetchImpl, url, options) {
  const { apiKey, maxBytes = DEFAULT_MAX_BYTES } = options
  const { response, text } = await requestRaw(fetchImpl, url, options)
  if (!response.ok) throw errorForStatus(response.status, text, apiKey)
  if (text.trim().length === 0) return {}
  try {
    return JSON.parse(text)
  } catch (error) {
    throw new FireworksApiError('invalid-response', 'Fireworks returned invalid JSON.', { retryable: true, cause: error })
  }
}

function accountIdOf(resourceName) {
  if (typeof resourceName !== 'string') return ''
  const match = /^accounts\/([^/]+)$/.exec(resourceName)
  return match === null ? '' : match[1]
}

function normalizeAccount(raw) {
  if (raw === null || typeof raw !== 'object') throw new FireworksApiError('invalid-response', 'Fireworks returned an invalid account row.', { retryable: true })
  const id = accountIdOf(raw.name)
  if (id.length === 0) throw new FireworksApiError('invalid-response', 'Fireworks returned an account without an id.', { retryable: true })
  return {
    id,
    displayName: typeof raw.displayName === 'string' ? raw.displayName : '',
    state: typeof raw.state === 'string' ? raw.state : '',
    suspendState: typeof raw.suspendState === 'string' ? raw.suspendState : '',
    ratelimitTier: Number.isFinite(Number(raw.ratelimitTier)) ? Number(raw.ratelimitTier) : 0,
    productivityOnly: raw.productivityOnly === true,
  }
}

function normalizeQuota(raw) {
  if (raw === null || typeof raw !== 'object') throw new FireworksApiError('invalid-response', 'Fireworks returned an invalid quota row.', { retryable: true })
  const resource = typeof raw.name === 'string' ? raw.name : ''
  const shortName = resource.split('/').pop() ?? ''
  if (shortName.length === 0) throw new FireworksApiError('invalid-response', 'Fireworks returned a quota without a name.', { retryable: true })
  const value = Number(raw.value)
  const maxValue = Number(raw.maxValue)
  const usage = Number(raw.usage)
  if (!Number.isFinite(value) || !Number.isFinite(maxValue) || !Number.isFinite(usage)) {
    throw new FireworksApiError('invalid-response', 'Fireworks returned a quota with non-numeric limits.', { retryable: true })
  }
  return { name: resource, shortName, value, maxValue, usage }
}

function normalizeModel(raw) {
  if (raw === null || typeof raw !== 'object' || typeof raw.id !== 'string' || raw.id.length === 0) {
    throw new FireworksApiError('invalid-response', 'Fireworks returned an invalid model row.', { retryable: true })
  }
  return {
    id: raw.id,
    kind: typeof raw.kind === 'string' ? raw.kind : '',
    created: Number.isFinite(Number(raw.created)) ? Number(raw.created) : 0,
    supportsChat: raw.supports_chat === true,
    supportsImageInput: raw.supports_image_input === true,
    supportsTools: raw.supports_tools === true,
    contextLength: Number.isFinite(Number(raw.context_length)) && Number(raw.context_length) > 0 ? Number(raw.context_length) : null,
  }
}

function normalizeNexusPlan(raw) {
  if (raw === null || typeof raw !== 'object') {
    throw new FireworksApiError('invalid-response', 'Fireworks returned an invalid Nexus plan row.', { retryable: true })
  }
  const tier = typeof raw.tier === 'string' ? raw.tier.trim() : ''
  if (tier.length === 0) {
    throw new FireworksApiError('invalid-response', 'Fireworks returned a Nexus plan without a tier.', { retryable: true })
  }
  return {
    name: typeof raw.name === 'string' ? raw.name : '',
    tier,
    level: typeof raw.level === 'string' ? raw.level : '',
    state: typeof raw.state === 'string' ? raw.state : '',
    currentPeriodStartTime: typeof raw.currentPeriodStartTime === 'string' ? raw.currentPeriodStartTime : '',
    currentPeriodEndTime: typeof raw.currentPeriodEndTime === 'string' ? raw.currentPeriodEndTime : '',
    startTime: typeof raw.startTime === 'string' ? raw.startTime : '',
    endTime: typeof raw.endTime === 'string' ? raw.endTime : '',
    overageEnabled: typeof raw.overageEnabled === 'boolean' ? raw.overageEnabled : null,
    allowModelChoice: raw.allowModelChoice === true,
    seatCount: Number.isFinite(Number(raw.seatCount)) ? Number(raw.seatCount) : 0,
    memberSeatCount: Number.isFinite(Number(raw.memberSeatCount)) ? Number(raw.memberSeatCount) : 0,
  }
}

function normalizeNexusWindow(raw, label) {
  if (raw === null || raw === undefined) return null
  if (typeof raw !== 'object') {
    throw new FireworksApiError('invalid-response', `Fireworks returned an invalid Nexus ${label} window.`, { retryable: true })
  }
  const usedPercent = Number(raw.usedPercent)
  if (!Number.isFinite(usedPercent) || usedPercent < 0) {
    throw new FireworksApiError('invalid-response', `Fireworks returned an invalid Nexus ${label} percentage.`, { retryable: true })
  }
  return {
    usedPercent,
    startTime: typeof raw.startTime === 'string' ? raw.startTime : '',
    endTime: typeof raw.endTime === 'string' ? raw.endTime : '',
  }
}

function normalizeNexusPlanUsage(raw) {
  if (raw === null || typeof raw !== 'object') {
    throw new FireworksApiError('invalid-response', 'Fireworks returned an invalid Nexus plan usage response.', { retryable: true })
  }
  return {
    monthly: normalizeNexusWindow(raw.monthly, 'monthly'),
    rollingWindow: normalizeNexusWindow(raw.rollingWindow, 'session'),
    overageStatus: typeof raw.overageStatus === 'string' ? raw.overageStatus : 'OVERAGE_STATUS_UNSPECIFIED',
  }
}

/** Fireworks REST client bound to one API key. */
export class FireworksClient {
  /**
   * @param {{ apiKey: string, fetchImpl?: typeof fetch, origin?: string, timeoutMs?: number, maxBytes?: number }} options
   */
  constructor(options) {
    this.apiKey = normalizeApiKey(options.apiKey)
    this.fetchImpl = options.fetchImpl ?? fetch
    this.origin = (options.origin ?? FIREWORKS_ORIGIN).replace(/\/+$/, '')
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
    this.maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES
  }

  async request(path, options = {}) {
    return requestJson(this.fetchImpl, `${this.origin}${path}`, {
      apiKey: this.apiKey,
      timeoutMs: this.timeoutMs,
      maxBytes: this.maxBytes,
      ...options,
    })
  }

  /**
   * Resolve the caller's identity from the gateway headers. The email is used
   * only on the Host to resolve the Nexus user id; it is never returned to the
   * browser or written to logs.
   */
  async verifyIdentity() {
    const { response, text } = await requestRaw(this.fetchImpl, `${this.origin}/verifyApiKey`, {
      apiKey: this.apiKey,
      timeoutMs: this.timeoutMs,
      maxBytes: this.maxBytes,
    })
    if (!response.ok) throw errorForStatus(response.status, text, this.apiKey)
    const accountId = response.headers.get('x-fireworks-account-id') ?? ''
    if (accountId.length === 0) {
      throw new FireworksApiError('invalid-response', 'Fireworks identity response did not include an account id.', { retryable: true })
    }
    return {
      accountId,
      email: response.headers.get('x-fireworks-developer-email') ?? '',
      apiKeyId: response.headers.get('x-fireworks-api-key-id') ?? '',
    }
  }

  /** List every account visible to the key (bounded pagination). */
  async listAccounts() {
    const accounts = []
    let pageToken = ''
    for (let page = 0; page < 10; page += 1) {
      const query = new URLSearchParams({ pageSize: '200' })
      if (pageToken.length > 0) query.set('pageToken', pageToken)
      const body = await this.request(`/v1/accounts?${query}`)
      if (!Array.isArray(body.accounts)) throw new FireworksApiError('invalid-response', 'Fireworks returned no account list.', { retryable: true })
      for (const row of body.accounts) accounts.push(normalizeAccount(row))
      pageToken = typeof body.nextPageToken === 'string' ? body.nextPageToken : ''
      if (pageToken.length === 0) break
    }
    return accounts
  }

  /** List the inference model catalog (chat and non-chat rows). */
  async listModels() {
    const query = new URLSearchParams({ pageSize: '200' })
    const body = await this.request(`/inference/v1/models?${query}`)
    if (!Array.isArray(body.data)) throw new FireworksApiError('invalid-response', 'Fireworks returned no model list.', { retryable: true })
    return body.data.map(normalizeModel)
  }

  /** List every quota row for one account. */
  async listQuotas(accountId) {
    const quotas = []
    let pageToken = ''
    for (let page = 0; page < 10; page += 1) {
      const query = new URLSearchParams({ pageSize: '200' })
      if (pageToken.length > 0) query.set('pageToken', pageToken)
      const body = await this.request(`/v1/accounts/${encodeURIComponent(accountId)}/quotas?${query}`)
      if (!Array.isArray(body.quotas)) throw new FireworksApiError('invalid-response', 'Fireworks returned no quota list.', { retryable: true })
      for (const row of body.quotas) quotas.push(normalizeQuota(row))
      pageToken = typeof body.nextPageToken === 'string' ? body.nextPageToken : ''
      if (pageToken.length === 0) break
    }
    return quotas
  }

  /** Nexus subscription plans visible to the key for one account. */
  async listNexusPlans(accountId) {
    const query = new URLSearchParams({ pageSize: '10' })
    const body = await this.request(`/v1/accounts/${encodeURIComponent(accountId)}/nexusPlans?${query}`)
    if (!Array.isArray(body.nexusPlans)) {
      throw new FireworksApiError('invalid-response', 'Fireworks returned no Nexus plan list.', { retryable: true })
    }
    return body.nexusPlans.map(normalizeNexusPlan)
  }

  /**
   * Resolve the Nexus user id for the signed-in email. The users endpoint
   * requires a concrete user id for `nexusPlanUsage`; wildcards are refused.
   * Never guess: on a Team/Enterprise account another member's usage must not
   * be shown, so an exact (case-insensitive) email match is required.
   */
  async resolveNexusUser(accountId, email) {
    if (typeof email !== 'string' || email.trim().length === 0) {
      throw new FireworksApiError('identity-unavailable', 'Fireworks did not report the signed-in email for this key.', { retryable: false })
    }
    const wanted = email.trim().toLowerCase()
    let pageToken = ''
    for (let page = 0; page < 10; page += 1) {
      const query = new URLSearchParams({ filter: `email="${email.trim()}"`, pageSize: '50' })
      if (pageToken.length > 0) query.set('pageToken', pageToken)
      const body = await this.request(`/v1/accounts/${encodeURIComponent(accountId)}/users?${query}`)
      if (!Array.isArray(body.users)) {
        throw new FireworksApiError('invalid-response', 'Fireworks returned no user list.', { retryable: true })
      }
      const user = body.users.find((row) => typeof row?.email === 'string' && row.email.trim().toLowerCase() === wanted)
      if (user !== undefined) {
        const name = typeof user.name === 'string' ? user.name : ''
        const userId = name.split('/').pop() ?? ''
        if (userId.length === 0) {
          throw new FireworksApiError('identity-unavailable', 'Fireworks returned a user without an id.', { retryable: false })
        }
        return userId
      }
      pageToken = typeof body.nextPageToken === 'string' ? body.nextPageToken : ''
      if (pageToken.length === 0) break
    }
    throw new FireworksApiError('identity-unavailable', 'Fireworks did not find the signed-in user for this API key.', { retryable: false })
  }

  /** Included-usage windows for one Nexus user (monthly and 5-hour session). */
  async getNexusPlanUsage(accountId, userId) {
    const body = await this.request(
      `/v1/accounts/${encodeURIComponent(accountId)}/users/${encodeURIComponent(userId)}/nexusPlanUsage`,
    )
    return normalizeNexusPlanUsage(body)
  }

  /** Rated billing line items and optional daily buckets for one inclusive-start/exclusive-end range. */
  async getBillingSummary(accountId, { startTime, endTime, timeoutMs }) {
    const query = new URLSearchParams({ startTime, endTime, granularity: 'DAILY' })
    const body = await this.request(`/v1/accounts/${encodeURIComponent(accountId)}/billing/summary?${query}`, timeoutMs === undefined ? {} : { timeoutMs })
    if (!Array.isArray(body.lineItems)) throw new FireworksApiError('invalid-response', 'Fireworks returned an invalid billing summary.', { retryable: true })
    return {
      lineItems: body.lineItems,
      usageBuckets: Array.isArray(body.usageBuckets) ? body.usageBuckets : [],
    }
  }

  /** Metered serverless usage grouped by model for one inclusive-start/exclusive-end range. */
  async getBillingUsage(accountId, { startTime, endTime, timeoutMs }) {
    const query = new URLSearchParams({ startTime, endTime, usageType: 'SERVERLESS', groupBy: 'model_name' })
    const body = await this.request(`/v1/accounts/${encodeURIComponent(accountId)}/billingUsage?${query}`, timeoutMs === undefined ? {} : { timeoutMs })
    if (!Array.isArray(body.serverlessCosts)) throw new FireworksApiError('invalid-response', 'Fireworks returned an invalid usage report.', { retryable: true })
    return {
      serverlessCosts: body.serverlessCosts,
      dedicatedCosts: Array.isArray(body.dedicatedCosts) ? body.dedicatedCosts : [],
      trainingCosts: Array.isArray(body.trainingCosts) ? body.trainingCosts : [],
    }
  }
}
