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
export const DEFAULT_LLM_ENTRY_ID = 'llm-pi-ai'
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
    const name = duplicate ? `${short}${router ? ' (router)' : ''}` : short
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
 * Build the `llm-pi-ai` provider route for Fireworks.
 * @param {Array<Record<string, unknown>>} models rows from {@link buildModelCatalog}
 * @param {{ providerId?: string, apiKeyRef: string, enableReasoning?: boolean, displayName?: string }} options
 */
export function buildProviderRoute(models, options) {
  const {
    providerId = DEFAULT_PROVIDER_ID,
    apiKeyRef,
    enableReasoning = true,
    displayName = 'Fireworks',
  } = options
  if (typeof apiKeyRef !== 'string' || apiKeyRef.length === 0) throw new Error('A credential reference is required for the Fireworks route.')
  if (!Array.isArray(models) || models.length === 0) throw new Error('At least one Fireworks chat model is required.')
  const route = {
    displayName,
    apiKeyEnv: apiKeyRef,
    api: 'openai-completions',
    baseURL: FIREWORKS_API_BASE,
    models: models.map((model) => ({
      id: model.id,
      name: model.name,
      contextWindow: model.contextWindow ?? DEFAULT_CONTEXT_WINDOW,
      input: [...(model.inputModalities ?? ['text'])],
      ...(enableReasoning && model.reasoning ? { reasoningEfforts: { ...REASONING_EFFORTS } } : {}),
    })),
  }
  if (enableReasoning) route.reasoning = 'high'
  return { providerId, route }
}

/**
 * Merge one provider route into an `llm-pi-ai` config while preserving every
 * other route and field. Returns a new object; the input is not mutated.
 */
export function mergeProviderRoute(existingConfig, providerId, route) {
  if (existingConfig !== null && typeof existingConfig === 'object' && Array.isArray(existingConfig)) {
    throw new Error('The llm-pi-ai configuration is not a mapping and cannot be updated.')
  }
  const current = existingConfig !== null && typeof existingConfig === 'object' ? existingConfig : {}
  if (current.providers !== undefined && (current.providers === null || typeof current.providers !== 'object' || Array.isArray(current.providers))) {
    throw new Error('The llm-pi-ai providers configuration is not a mapping and cannot be updated.')
  }
  return {
    ...current,
    providers: {
      ...(current.providers ?? {}),
      [providerId]: route,
    },
  }
}

/** Whether the current `llm-pi-ai` config already carries the route. */
export function hasProviderRoute(existingConfig, providerId = DEFAULT_PROVIDER_ID) {
  return existingConfig !== null
    && typeof existingConfig === 'object'
    && existingConfig.providers !== null
    && typeof existingConfig.providers === 'object'
    && existingConfig.providers[providerId] !== undefined
}

/** Safe summary of the current route for `status()`; never exposes a key. */
export function routeSummary(existingConfig, providerId = DEFAULT_PROVIDER_ID) {
  const route = existingConfig?.providers?.[providerId]
  if (route === null || typeof route !== 'object') return null
  return {
    displayName: typeof route.displayName === 'string' ? route.displayName : providerId,
    apiKeyEnv: typeof route.apiKeyEnv === 'string' ? route.apiKeyEnv : '',
    modelCount: Array.isArray(route.models) ? route.models.length : 0,
    baseURL: typeof route.baseURL === 'string' ? route.baseURL : '',
  }
}
