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
 * One JSON request against the Fireworks API.
 * @param {typeof fetch} fetchImpl
 * @param {string} url
 * @param {{ apiKey: string, method?: string, body?: unknown, signal?: AbortSignal, timeoutMs?: number, maxBytes?: number }} options
 */
async function requestJson(fetchImpl, url, options) {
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

  /** Rated billing line items and optional daily buckets for one inclusive-start/exclusive-end range. */
  async getBillingSummary(accountId, { startTime, endTime }) {
    const query = new URLSearchParams({ startTime, endTime, granularity: 'DAILY' })
    const body = await this.request(`/v1/accounts/${encodeURIComponent(accountId)}/billing/summary?${query}`)
    if (!Array.isArray(body.lineItems)) throw new FireworksApiError('invalid-response', 'Fireworks returned an invalid billing summary.', { retryable: true })
    return {
      lineItems: body.lineItems,
      usageBuckets: Array.isArray(body.usageBuckets) ? body.usageBuckets : [],
    }
  }

  /** Metered serverless usage grouped by model for one inclusive-start/exclusive-end range. */
  async getBillingUsage(accountId, { startTime, endTime }) {
    const query = new URLSearchParams({ startTime, endTime, usageType: 'SERVERLESS', groupBy: 'model_name' })
    const body = await this.request(`/v1/accounts/${encodeURIComponent(accountId)}/billingUsage?${query}`)
    if (!Array.isArray(body.serverlessCosts)) throw new FireworksApiError('invalid-response', 'Fireworks returned an invalid usage report.', { retryable: true })
    return {
      serverlessCosts: body.serverlessCosts,
      dedicatedCosts: Array.isArray(body.dedicatedCosts) ? body.dedicatedCosts : [],
      trainingCosts: Array.isArray(body.trainingCosts) ? body.trainingCosts : [],
    }
  }
}
