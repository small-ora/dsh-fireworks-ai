/**
 * Fireworks business logic, independent of Cordis and Typert.
 *
 * The Host service wrapper translates {@link FireworksPluginError} and
 * {@link FireworksApiError} into RemoteError values; unit tests exercise this
 * controller directly with fake credentials/config/editor services.
 */

import { FireworksApiError, FireworksClient, normalizeApiKey } from './api.js'
import { buildUsageView, utcMonthRange } from './usage.js'
import {
  buildModelCatalog,
  buildProviderRoute,
  chooseDefaultModel,
  enabledModelIdsFromRow,
  hasProviderRoute,
  mergeProviderRoute,
  normalizeEnabledModelList,
  normalizeModelId,
  routeSummary,
} from './models.js'

const USAGE_TTL_MS = 30_000
const MODELS_TTL_MS = 5 * 60_000
const LLM_PI_AI_NAME = '@deepseek-ai/dsh-llm-pi-ai/provider'

/** A user-visible failure owned by this plugin. */
export class FireworksPluginError extends Error {
  /**
   * @param {string} code stable `fireworks/*` code
   * @param {string} message safe user-facing message
   * @param {Record<string, unknown>} [details]
   * @param {{ cause?: unknown }} [options]
   */
  constructor(code, message, details = {}, options = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause })
    this.name = 'FireworksPluginError'
    this.code = code
    this.details = details
  }
}

function safeMessage(error) {
  if (error instanceof FireworksPluginError || error instanceof FireworksApiError) return error.message
  const raw = error instanceof Error ? error.message : ''
  // Third-party errors can quote a request; strip token-shaped material before
  // it reaches a warning or a Remote failure message.
  const scrubbed = raw
    .replace(/fw_[A-Za-z0-9_-]{8,}/g, '[redacted]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/\b[A-Za-z0-9_-]{40,}\b/g, '[redacted]')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
  return scrubbed.length > 0 ? scrubbed.slice(0, 240) : 'Fireworks request failed unexpectedly.'
}

function asRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {}
}

function normalizeConnectInput(input) {
  const source = asRecord(input)
  const result = {}
  if (source.apiKey !== undefined) {
    if (typeof source.apiKey !== 'string') throw new FireworksPluginError('fireworks/invalid-input', 'Enter a Fireworks API key as text.', { field: 'apiKey' })
    if (source.apiKey.trim().length > 0) result.apiKey = source.apiKey
  }
  if (source.accountId !== undefined) {
    if (typeof source.accountId !== 'string' || source.accountId.trim().length === 0 || source.accountId.length > 128) {
      throw new FireworksPluginError('fireworks/invalid-input', 'The account id is invalid.', { field: 'accountId' })
    }
    result.accountId = source.accountId.trim()
  }
  return result
}

function normalizeRefreshInput(input) {
  const source = asRecord(input)
  if (source.refresh !== undefined && typeof source.refresh !== 'boolean') {
    throw new FireworksPluginError('fireworks/invalid-input', 'The refresh flag must be true or false.', { field: 'refresh' })
  }
  return { refresh: source.refresh === true }
}

function normalizeSelection(input) {
  const source = asRecord(input)
  const modelId = normalizeModelId(source.modelId)
  if (modelId === null) throw new FireworksPluginError('fireworks/invalid-input', 'Choose a Fireworks model.', { field: 'modelId' })
  return { modelId }
}

function normalizeVisibility(input) {
  const source = asRecord(input)
  const enabledModelIds = normalizeEnabledModelList(source.enabledModelIds)
  if (enabledModelIds === null) {
    throw new FireworksPluginError(
      'fireworks/invalid-input',
      'Choose at least one Fireworks model to enable.',
      { field: 'enabledModelIds' },
    )
  }
  return { enabledModelIds }
}

/** A 403/404 from the private Nexus endpoints means this key has no plan. */
function isNexusUnavailable(error) {
  return error instanceof FireworksApiError
    && (error.code === 'not-found' || error.code === 'forbidden'
      || (error.code === 'api-error' && (error.status === 400 || error.status === 403 || error.status === 404)))
}

export class FireworksController {
  /**
   * @param {{
   *   ctx: { get(name: string): any, [key: string]: any },
   *   config: Record<string, any>,
   *   fetchImpl?: typeof fetch,
   *   origin?: string,
   *   now?: () => Date,
   *   usageTtlMs?: number,
   *   modelsTtlMs?: number,
   * }} options
   */
  constructor(options) {
    this.ctx = options.ctx
    this.config = options.config
    this.fetchImpl = options.fetchImpl
    this.origin = options.origin
    this.now = options.now ?? (() => new Date())
    this.usageTtlMs = options.usageTtlMs ?? USAGE_TTL_MS
    this.modelsTtlMs = options.modelsTtlMs ?? MODELS_TTL_MS
    this.usageCache = null
    this.modelsCache = null
    this.lastAccount = null
    this.lastUsage = null
    this.activeAccountId = null
  }

  get(name) {
    if (typeof this.ctx.get === 'function') {
      const value = this.ctx.get(name)
      if (value !== undefined) return value
    }
    return this.ctx[name]
  }

  /** Resolve the configured credential without exposing it. */
  async credentialInfo() {
    const credentials = this.get('credentials')
    if (credentials === undefined) return { configured: false, source: 'none', writable: false }
    try {
      const info = await credentials.describe(this.config.apiKeyRef)
      return {
        configured: info?.configured === true,
        source: typeof info?.source === 'string' ? info.source : 'none',
        writable: info?.writable === true,
      }
    } catch {
      return { configured: false, source: 'none', writable: false }
    }
  }

  async resolveKey() {
    const credentials = this.get('credentials')
    if (credentials === undefined) {
      throw new FireworksPluginError('fireworks/no-credentials', 'DSH credentials service is unavailable; mount the credentials service before connecting Fireworks.', { ref: this.config.apiKeyRef })
    }
    let hit
    try {
      hit = await credentials.resolve(this.config.apiKeyRef)
    } catch (error) {
      throw new FireworksPluginError('fireworks/no-credentials', 'Could not read the Fireworks credential from DSH.', { ref: this.config.apiKeyRef }, { cause: error })
    }
    if (typeof hit?.value === 'string' && hit.value.length > 0) return hit.value
    throw new FireworksPluginError('fireworks/not-connected', `No Fireworks API key is configured for ${this.config.apiKeyRef}.`, { ref: this.config.apiKeyRef })
  }

  makeClient(key) {
    return new FireworksClient({
      apiKey: key,
      ...(this.fetchImpl === undefined ? {} : { fetchImpl: this.fetchImpl }),
      ...(this.origin === undefined ? {} : { origin: this.origin }),
      timeoutMs: this.config.timeoutMs,
    })
  }

  findLlmEntry() {
    const editor = this.get('configEditor')
    if (editor === undefined) {
      throw new FireworksPluginError('fireworks/route-unavailable', 'DSH configuration editor is unavailable, so the Fireworks model route cannot be configured.', { entryId: this.config.llmEntryId })
    }
    const entries = editor.entries()
    const entry = entries.find((candidate) => candidate.options?.id === this.config.llmEntryId)
      ?? entries.find((candidate) => candidate.options?.name === LLM_PI_AI_NAME)
    if (entry === undefined) {
      throw new FireworksPluginError(
        'fireworks/route-unavailable',
        `No editable ${LLM_PI_AI_NAME} row was found (expected id "${this.config.llmEntryId}"). Enable the Fireworks bundle or add that provider row to this profile, then retry.`,
        { entryId: this.config.llmEntryId },
      )
    }
    return { editor, entry }
  }

  routeConfig() {
    try {
      const { entry } = this.findLlmEntry()
      return asRecord(entry.options?.config)
    } catch {
      return undefined
    }
  }

  defaultSelection() {
    const service = this.get('agentDefaultModel')
    if (service === undefined) return null
    try {
      const selection = service.currentSelection()
      if (selection === null || typeof selection !== 'object') return null
      return {
        provider: String(selection.provider ?? ''),
        model: String(selection.model ?? ''),
        ...(selection.reasoningEffort === undefined ? {} : { reasoningEffort: String(selection.reasoningEffort) }),
      }
    } catch {
      return null
    }
  }

  async saveDefault(selection) {
    const service = this.get('agentDefaultModel')
    if (service === undefined) {
      throw new FireworksPluginError('fireworks/default-model-unavailable', 'DSH default-model service is unavailable; the model route is configured but the default was not saved.', {})
    }
    await service.saveSelection(selection)
  }

  /** Current connection, route, and default-model state for the Settings page. */
  async status() {
    const credential = await this.credentialInfo()
    let routeError = null
    let route = null
    try {
      route = routeSummary(this.routeConfig(), this.config.providerId)
      if (route === null) {
        // Validate the entry exists even when the route is not configured yet.
        this.findLlmEntry()
      }
    } catch (error) {
      routeError = safeMessage(error)
    }
    const defaultModel = this.defaultSelection()
    return {
      connected: credential.configured,
      apiKeyRef: this.config.apiKeyRef,
      apiKeyConfigured: credential.configured,
      apiKeySource: credential.source,
      accountId: this.lastAccount?.id ?? '',
      accounts: this.lastAccount === null ? [] : [this.lastAccount],
      providerId: this.config.providerId,
      llmEntryId: this.config.llmEntryId,
      routeConfigured: route !== null,
      route,
      routeError,
      defaultModel,
      enableReasoning: this.config.enableReasoning,
      usageDisplay: this.config.usageDisplay,
      displayName: this.config.displayName,
    }
  }

  /**
   * Validate and store a key, configure the Fireworks route, and optionally
   * set the default model when the current default is absent or already ours.
   * @param {{ apiKey?: string, accountId?: string }} input
   */
  async connect(input) {
    const normalized = normalizeConnectInput(input)
    let key
    if (normalized.apiKey !== undefined) {
      key = normalizeApiKey(normalized.apiKey)
    } else {
      key = await this.resolveKey()
    }
    const client = this.makeClient(key)
    const accounts = await client.listAccounts()
    if (accounts.length === 0) {
      throw new FireworksPluginError('fireworks/no-accounts', 'This Fireworks API key can see no accounts. Check that the key belongs to an active account.', {})
    }
    const account = normalized.accountId === undefined
      ? accounts[0]
      : accounts.find((row) => row.id === normalized.accountId)
    if (account === undefined) {
      throw new FireworksPluginError('fireworks/account-unavailable', 'The selected Fireworks account is not visible to this API key.', { accountId: normalized.accountId })
    }
    const rawModels = await client.listModels()
    const models = buildModelCatalog(rawModels)
    if (models.length === 0) {
      throw new FireworksPluginError('fireworks/no-models', 'Fireworks returned no chat models for this account.', {})
    }

    const credentials = this.get('credentials')
    if (credentials === undefined) {
      throw new FireworksPluginError('fireworks/no-credentials', 'DSH credentials service is unavailable, so the Fireworks key cannot be saved.', { ref: this.config.apiKeyRef })
    }
    await credentials.set(this.config.apiKeyRef, key)
    this.usageCache = null
    this.modelsCache = null
    this.lastAccount = account
    this.activeAccountId = account.id

    let enabledIds
    try {
      const existing = this.routeConfig()
      // An explicit allowlist is the user's choice and survives reconnect.
      // A row from before the visibility feature has no allowlist, so connect
      // enables the full catalog just as it did before.
      enabledIds = Array.isArray(existing?.enabledModels)
        ? enabledModelIdsFromRow(existing, models)
        : models.map((model) => model.id)
      await this.writeRoute(models, enabledIds)
    } catch (error) {
      const message = safeMessage(error)
      throw new FireworksPluginError(
        'fireworks/route-update-failed',
        `The Fireworks API key was saved, but the model route could not be configured: ${message}`,
        { entryId: this.config.llmEntryId },
        { cause: error },
      )
    }
    const enabledModels = models.filter((model) => enabledIds.includes(model.id))

    const current = this.defaultSelection()
    const recommendedModel = chooseDefaultModel(enabledModels, {
      currentSelection: current,
      preferredModel: this.config.defaultModel,
      providerId: this.config.providerId,
    })
    let defaultSaved = false
    let warning = null
    if (recommendedModel !== null && (current === null || current.provider === this.config.providerId)) {
      const selection = {
        provider: this.config.providerId,
        model: recommendedModel,
        ...(this.config.enableReasoning && this.reasoningFor(enabledModels, recommendedModel) ? { reasoningEffort: 'high' } : {}),
      }
      try {
        await this.saveDefault(selection)
        defaultSaved = true
      } catch (error) {
        warning = safeMessage(error)
      }
    }

    return {
      status: await this.status(),
      account,
      modelCount: models.length,
      enabledModelCount: enabledModels.length,
      recommendedModel,
      defaultSaved,
      warning,
    }
  }

  reasoningFor(models, modelId) {
    const model = models.find((row) => row.id === modelId)
    return model?.reasoning === true && this.config.enableReasoning
  }

  async writeRoute(models, enabledModelIds) {
    const { editor, entry } = this.findLlmEntry()
    const { route } = buildProviderRoute(models, {
      providerId: this.config.providerId,
      apiKeyRef: this.config.apiKeyRef,
      enableReasoning: this.config.enableReasoning,
      displayName: this.config.displayName,
      enabledModelIds,
    })
    try {
      await editor.edit(entry, (current) => mergeProviderRoute(current, this.config.providerId, route))
    } catch (error) {
      throw new FireworksPluginError(
        'fireworks/route-update-failed',
        `Could not update the ${LLM_PI_AI_NAME} row: ${safeMessage(error)}`,
        { entryId: this.config.llmEntryId },
        { cause: error },
      )
    }
    return route
  }

  /**
   * Fetch the account's Nexus subscription, quota, billing, and token usage.
   * Nexus subscription is preferred when present; the pay-as-you-go reports
   * remain best-effort so one slow report never hides the other data.
   * @param {{ refresh?: boolean }} [input]
   */
  async usage(input = {}) {
    const { refresh } = normalizeRefreshInput(input)
    if (!refresh && this.usageCache !== null && Date.now() - this.usageCache.at < this.usageTtlMs) {
      return { ...this.usageCache.view, cached: true }
    }
    const key = await this.resolveKey()
    const client = this.makeClient(key)
    const accounts = await client.listAccounts()
    if (accounts.length === 0) {
      throw new FireworksPluginError('fireworks/no-accounts', 'This Fireworks API key can see no accounts.', {})
    }
    const account = accounts.find((row) => row.id === this.activeAccountId) ?? accounts[0]
    this.activeAccountId = account.id
    const period = utcMonthRange(this.now())
    // Plan and quota endpoints are fast and required to decide the mode.
    // Billing reports can take 10-15s (or hang); once an active subscription is
    // known, cap them so subscription usage is not held hostage by payg data.
    const [planResult, quotasResult] = await Promise.allSettled([
      client.listNexusPlans(account.id),
      client.listQuotas(account.id),
    ])
    const errors = {}
    let quotas = []
    if (quotasResult.status === 'fulfilled') {
      quotas = quotasResult.value
    } else if (quotasResult.reason instanceof FireworksApiError && quotasResult.reason.code === 'auth-failed') {
      // Preserve the old fail-loud behavior for a rejected key.
      throw quotasResult.reason
    } else {
      errors.quotas = safeMessage(quotasResult.reason)
    }
    let plan = null
    if (planResult.status === 'fulfilled') {
      plan = planResult.value.find((row) => row.state === 'ACTIVE') ?? null
    } else if (!isNexusUnavailable(planResult.reason)) {
      errors.plan = safeMessage(planResult.reason)
    }

    const billingTimeout = plan !== null ? Math.min(this.config.timeoutMs, 4_000) : this.config.timeoutMs
    const billingPromise = Promise.allSettled([
      client.getBillingSummary(account.id, { ...period, timeoutMs: billingTimeout }),
      client.getBillingUsage(account.id, { ...period, timeoutMs: billingTimeout }),
    ])
    const planUsagePromise = plan === null ? Promise.resolve(null) : (async () => {
      try {
        const identity = await client.verifyIdentity()
        if (identity.email.length === 0) {
          throw new FireworksApiError('identity-unavailable', 'Fireworks did not report the signed-in email for this key.', { retryable: false })
        }
        const userId = await client.resolveNexusUser(account.id, identity.email)
        return await client.getNexusPlanUsage(account.id, userId)
      } catch (error) {
        if (error instanceof FireworksApiError && error.code === 'auth-failed') throw error
        errors.planUsage = safeMessage(error)
        return null
      }
    })()
    const [billingResults, planUsage] = await Promise.all([billingPromise, planUsagePromise])
    const [summaryResult, usageResult] = billingResults
    let summary
    if (summaryResult.status === 'fulfilled') summary = summaryResult.value
    else errors.summary = safeMessage(summaryResult.reason)
    let billingUsage
    if (usageResult.status === 'fulfilled') billingUsage = usageResult.value
    else errors.usage = safeMessage(usageResult.reason)

    const view = buildUsageView({
      account,
      quotas,
      ...(plan === null ? {} : { plan }),
      ...(planUsage === null ? {} : { planUsage }),
      ...(summary === undefined ? {} : { summary }),
      ...(billingUsage === undefined ? {} : { billingUsage }),
      period,
      fetchedAt: this.now().toISOString(),
      cached: false,
      errors,
    })
    this.lastAccount = account
    this.lastUsage = view
    this.usageCache = { at: Date.now(), view }
    return view
  }

  /**
   * Fetch and shape the Fireworks chat model catalog.
   * @param {{ refresh?: boolean }} [input]
   */
  async models(input = {}) {
    const { refresh } = normalizeRefreshInput(input)
    if (!refresh && this.modelsCache !== null && Date.now() - this.modelsCache.at < this.modelsTtlMs) {
      const cached = this.modelsCache.value
      const enabledModelIds = this.enabledIdsFor(cached.models)
      return { ...cached, enabledModelIds, enabledCount: enabledModelIds.length, cached: true }
    }
    const key = await this.resolveKey()
    const client = this.makeClient(key)
    const raw = await client.listModels()
    const models = buildModelCatalog(raw)
    if (models.length === 0) {
      throw new FireworksPluginError('fireworks/no-models', 'Fireworks returned no chat models.', {})
    }
    const enabledModelIds = this.enabledIdsFor(models)
    const value = {
      models,
      count: models.length,
      enabledModelIds,
      enabledCount: enabledModelIds.length,
      fetchedAt: this.now().toISOString(),
      cached: false,
      providerId: this.config.providerId,
    }
    this.modelsCache = { at: Date.now(), value }
    return value
  }

  /** Enabled ids for a catalog, derived from the live provider row. */
  enabledIdsFor(models) {
    try {
      const row = this.routeConfig()
      if (row !== undefined) return enabledModelIdsFromRow(row, models)
    } catch {
      // A missing route is reported by connect/selectModel; the catalog view
      // still offers every model.
    }
    return models.map((model) => model.id)
  }

  /**
   * Save the chosen model as the default while preserving the enabled-model
   * allowlist. The Client separately asks the current Session to switch, which
   * keeps this Host method free of Session resolution.
   * @param {{ modelId: string }} input
   */
  async selectModel(input) {
    const { modelId } = normalizeSelection(input)
    await this.resolveKey()
    const catalog = await this.models({ refresh: false })
    const model = catalog.models.find((row) => row.id === modelId)
    if (model === undefined) {
      throw new FireworksPluginError('fireworks/model-unavailable', 'That Fireworks model is not in the current catalog. Refresh models and choose again.', { modelId })
    }
    if (!catalog.enabledModelIds.includes(modelId)) {
      throw new FireworksPluginError('fireworks/model-disabled', 'Enable this Fireworks model in Settings before selecting it.', { modelId })
    }
    await this.writeRoute(catalog.models, catalog.enabledModelIds)
    const reasoningEffort = this.config.enableReasoning && model.reasoning ? 'high' : undefined
    const selection = {
      provider: this.config.providerId,
      model: modelId,
      ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
    }
    let defaultSaved = false
    let warning = null
    try {
      await this.saveDefault(selection)
      defaultSaved = true
    } catch (error) {
      warning = safeMessage(error)
    }
    return {
      provider: selection.provider,
      model: selection.model,
      reasoningEffort: reasoningEffort ?? null,
      routeUpdated: true,
      defaultSaved,
      warning,
    }
  }

  /**
   * Replace the complete enabled-model allowlist, update the route, and move
   * the default model when the current one is disabled.
   * @param {{ enabledModelIds: string[] }} input
   */
  async setModelVisibility(input) {
    const { enabledModelIds } = normalizeVisibility(input)
    await this.resolveKey()
    const catalog = await this.models({ refresh: false })
    const catalogIds = new Set(catalog.models.map((model) => model.id))
    const unknown = enabledModelIds.filter((id) => !catalogIds.has(id))
    if (unknown.length > 0) {
      throw new FireworksPluginError(
        'fireworks/model-unavailable',
        'That Fireworks model is not in the current catalog. Refresh models and try again.',
        { modelIds: unknown },
      )
    }
    const enabledModels = catalog.models.filter((model) => enabledModelIds.includes(model.id))
    const orderedIds = enabledModels.map((model) => model.id)
    await this.writeRoute(catalog.models, orderedIds)

    const current = this.defaultSelection()
    let defaultChanged = false
    let warning = null
    let defaultModel = current
    if (current !== null && current.provider === this.config.providerId && !orderedIds.includes(current.model)) {
      const replacement = chooseDefaultModel(enabledModels, {
        currentSelection: null,
        preferredModel: this.config.defaultModel,
        providerId: this.config.providerId,
      })
      if (replacement !== null) {
        const selection = {
          provider: this.config.providerId,
          model: replacement,
          ...(this.config.enableReasoning && this.reasoningFor(enabledModels, replacement) ? { reasoningEffort: 'high' } : {}),
        }
        try {
          await this.saveDefault(selection)
          defaultChanged = true
          defaultModel = selection
        } catch (error) {
          warning = safeMessage(error)
        }
      }
    }
    return {
      enabledModelIds: orderedIds,
      enabledCount: orderedIds.length,
      routeUpdated: true,
      defaultModel,
      defaultChanged,
      warning,
    }
  }
}

export { hasProviderRoute }
