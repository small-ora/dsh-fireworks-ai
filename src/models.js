/**
 * Fireworks model catalog shaping and the `llm-pi-ai` route it feeds.
 *
 * Fireworks returns a mixed catalog of chat base models, routers, embeddings,
 * and rerankers. The DSH model picker should only see usable chat models, and
 * the provider route must preserve every other route already in the user's
 * `llm-pi-ai` entry.
 */

export const DEFAULT_CONTEXT_WINDOW = 131_072
export const DEFAULT_PROVIDER_ID = 'fireworks'
export const DEFAULT_LLM_ENTRY_ID = 'fireworks-llm'
export const PROVIDER_ROW_NAME = '@deepseek-ai/dsh-llm-pi-ai/provider'
export const FIREWORKS_API_BASE = 'https://api.fireworks.ai/inference/v1'

/** Offered reasoning efforts for models whose provider family supports Fireworks `reasoning_effort`. */
export const REASONING_EFFORTS = Object.freeze({
  off: null,
  low: 'low',
  medium: 'medium',
  high: 'high',
})

/** Fireworks does not publish a reasoning capability flag; these families are known to accept the control. */
const REASONING_FAMILY = /(?:^|\/)(?:deepseek|glm-5|kimi-k3|minimax-m[34]|hy4|ember|inkling|qwen3p8|nemotron|gpt-oss|auto|firerouter)/i

const EMBEDDING_HINT = /(?:embedding|rerank)/i

/** Short display name from a Fireworks resource id. */
export function modelShortName(id) {
  const parts = String(id).split('/')
  return parts[parts.length - 1] || String(id)
}

/** Whether a raw model row is a usable chat model for the picker. */
export function isChatModel(raw) {
  if (raw === null || typeof raw !== 'object') return false
  if (typeof raw.id !== 'string' || raw.id.length === 0) return false
  if (raw.supportsChat !== true) return false
  if (raw.kind === 'EMBEDDING_MODEL') return false
  if (EMBEDDING_HINT.test(raw.id)) return false
  return true
}

/** Whether a model family is known to accept Fireworks reasoning_effort. */
export function supportsReasoning(id) {
  return REASONING_FAMILY.test(String(id))
}

function modelGroup(id, kind) {
  if (String(id).includes('/models/')) return 0
  if (String(id).includes('/routers/')) return 1
  if (kind === 'ROUTER' || id === 'auto') return 2
  return 3
}

/**
 * Filter and shape the Fireworks catalog into picker-ready rows.
 * Base models come first, then routers, then generic routers such as `auto`.
 * @param {Array<Record<string, unknown>>} rawModels
 */
export function buildModelCatalog(rawModels) {
  const chat = (Array.isArray(rawModels) ? rawModels : []).filter(isChatModel)
  const shortCounts = new Map()
  for (const raw of chat) {
    const short = modelShortName(raw.id)
    shortCounts.set(short, (shortCounts.get(short) ?? 0) + 1)
  }
  const rows = chat.map((raw) => {
    const short = modelShortName(raw.id)
    const router = String(raw.id).includes('/routers/') || raw.kind === 'ROUTER'
    const duplicate = (shortCounts.get(short) ?? 0) > 1
    const name = duplicate ? (short === 'auto' ? raw.id : `${short}${router ? ' (router)' : ''}`) : short
    return {
      id: raw.id,
      name,
      kind: raw.kind ?? '',
      router,
      created: Number.isFinite(Number(raw.created)) ? Number(raw.created) : 0,
      contextWindow: Number.isFinite(Number(raw.contextLength)) && Number(raw.contextLength) > 0
        ? Number(raw.contextLength)
        : DEFAULT_CONTEXT_WINDOW,
      inputModalities: raw.supportsImageInput === true ? ['text', 'image'] : ['text'],
      supportsTools: raw.supportsTools === true,
      reasoning: supportsReasoning(raw.id),
    }
  })
  rows.sort((left, right) => {
    const group = modelGroup(left.id, left.kind) - modelGroup(right.id, right.kind)
    if (group !== 0) return group
    if (left.created !== right.created) return right.created - left.created
    return left.name.localeCompare(right.name)
  })
  return rows
}

/** Pick a sensible default without overwriting an existing Fireworks selection. */
export function chooseDefaultModel(models, { currentSelection, preferredModel, providerId = DEFAULT_PROVIDER_ID } = {}) {
  const ids = new Set(models.map((model) => model.id))
  if (currentSelection?.provider === providerId && ids.has(currentSelection.model)) return currentSelection.model
  if (typeof preferredModel === 'string' && ids.has(preferredModel)) return preferredModel
  for (const preferred of [
    'accounts/fireworks/models/deepseek-v4p1-flash-1214',
    'accounts/fireworks/models/deepseek-v4p1-flash',
    'accounts/fireworks/models/deepseek-v4p1-flash-1017',
  ]) {
    if (ids.has(preferred)) return preferred
  }
  return models.find((model) => !model.router)?.id ?? models[0]?.id ?? null
}

/** Validate a model id supplied by a browser Remote call. */
export function normalizeModelId(value) {
  if (typeof value !== 'string') return null
  const id = value.trim()
  if (id.length === 0 || id.length > 512 || /[\u0000-\u001f\u007f]/.test(id)) return null
  return id
}

/**
 * Validate a complete enabled-model allowlist supplied by the browser.
 * @param {unknown} value
 * @returns {string[] | null} unique ids, or null when the shape is invalid.
 */
export function normalizeEnabledModelList(value) {
  if (!Array.isArray(value) || value.length === 0 || value.length > 500) return null
  const ids = []
  for (const raw of value) {
    if (typeof raw !== 'string') return null
    const id = raw.trim()
    if (id.length === 0 || id.length > 512 || /[\u0000-\u001f\u007f]/.test(id)) return null
    if (!ids.includes(id)) ids.push(id)
  }
  return ids.length > 0 ? ids : null
}

/**
 * The enabled models for an existing route row, in catalog order.
 * `enabledModels` is the plugin's allowlist; a row from an older version has
 * only `models`, which is then treated as the enabled set. A missing or
 * unusable row enables the whole catalog so no model silently disappears.
 * @param {Record<string, unknown> | null | undefined} row
 * @param {Array<{ id: string }>} catalog
 * @returns {string[]}
 */
export function enabledModelIdsFromRow(row, catalog) {
  const catalogIds = new Set(catalog.map((model) => model.id))
  if (Array.isArray(row?.enabledModels)) {
    const listed = new Set(row.enabledModels.filter((id) => typeof id === 'string' && catalogIds.has(id)))
    const filtered = catalog.filter((model) => listed.has(model.id)).map((model) => model.id)
    if (filtered.length > 0) return filtered
  }
  if (Array.isArray(row?.models)) {
    const routed = new Set(row.models
      .map((model) => model?.id)
      .filter((id) => typeof id === 'string' && catalogIds.has(id)))
    const filtered = catalog.filter((model) => routed.has(model.id)).map((model) => model.id)
    if (filtered.length > 0) return filtered
  }
  return catalog.map((model) => model.id)
}

/**
 * Build the `llm-pi-ai` provider route for Fireworks.
 * @param {Array<Record<string, unknown>>} models rows from {@link buildModelCatalog}
 * @param {{ providerId?: string, apiKeyRef: string, enableReasoning?: boolean, displayName?: string, enabledModelIds?: string[] }} options
 */
export function buildProviderRoute(models, options) {
  const {
    providerId = DEFAULT_PROVIDER_ID,
    apiKeyRef,
    enableReasoning = true,
    displayName = 'Fireworks',
    enabledModelIds,
  } = options
  if (typeof apiKeyRef !== 'string' || apiKeyRef.length === 0) throw new Error('A credential reference is required for the Fireworks route.')
  if (!Array.isArray(models) || models.length === 0) throw new Error('At least one Fireworks chat model is required.')
  const allowed = enabledModelIds === undefined ? null : new Set(enabledModelIds)
  const selected = allowed === null ? models : models.filter((model) => allowed.has(model.id))
  if (selected.length === 0) throw new Error('At least one Fireworks chat model must remain enabled.')
  const route = {
    displayName,
    apiKeyEnv: apiKeyRef,
    api: 'openai-completions',
    baseURL: FIREWORKS_API_BASE,
    models: selected.map((model) => ({
      id: model.id,
      name: model.name,
      contextWindow: model.contextWindow ?? DEFAULT_CONTEXT_WINDOW,
      input: [...(model.inputModalities ?? ['text'])],
      ...(enableReasoning && model.reasoning ? { reasoningEfforts: { ...REASONING_EFFORTS } } : {}),
    })),
    ...(allowed === null ? {} : { enabledModels: selected.map((model) => model.id) }),
  }
  if (enableReasoning) route.reasoning = 'high'
  return { providerId, route }
}

/**
 * Merge one provider route into an `@deepseek-ai/dsh-llm-pi-ai/provider` row
 * config. The row config is flat: the route key lives in `provider`, with the
 * profile fields beside it. Returns a new object; the input is not mutated.
 */
export function mergeProviderRoute(existingConfig, providerId, route) {
  if (existingConfig !== null && typeof existingConfig === 'object' && Array.isArray(existingConfig)) {
    throw new Error('The Fireworks provider row configuration is not a mapping and cannot be updated.')
  }
  const current = existingConfig !== null && typeof existingConfig === 'object' ? existingConfig : {}
  if (current.provider !== undefined && current.provider !== providerId) {
    throw new Error(`The provider row is configured for route "${String(current.provider)}", not "${providerId}".`)
  }
  const merged = {
    ...current,
    provider: providerId,
    ...route,
  }
  if (route.enabledModels === undefined) delete merged.enabledModels
  return merged
}

/** Whether a provider row config already carries this route. */
export function hasProviderRoute(existingConfig, providerId = DEFAULT_PROVIDER_ID) {
  return existingConfig !== null
    && typeof existingConfig === 'object'
    && existingConfig.provider === providerId
    && Array.isArray(existingConfig.models)
}

/** Safe summary of the current route for `status()`; never exposes a key. */
export function routeSummary(existingConfig, providerId = DEFAULT_PROVIDER_ID) {
  if (existingConfig === null || typeof existingConfig !== 'object' || existingConfig.provider !== providerId) return null
  return {
    displayName: typeof existingConfig.displayName === 'string' ? existingConfig.displayName : providerId,
    apiKeyEnv: typeof existingConfig.apiKeyEnv === 'string' ? existingConfig.apiKeyEnv : '',
    modelCount: Array.isArray(existingConfig.models) ? existingConfig.models.length : 0,
    baseURL: typeof existingConfig.baseURL === 'string' ? existingConfig.baseURL : '',
  }
}
