/**
 * Host configuration for the Fireworks plugin.
 *
 * The plugin never stores credentials in configuration; `apiKeyRef` names a
 * DSH credential reference. Values are plain data so the row can live in the
 * user's profile patch without any build step.
 */

export const DEFAULT_CONFIG = Object.freeze({
  apiKeyRef: 'FIREWORKS_API_KEY',
  llmEntryId: 'fireworks-llm',
  providerId: 'fireworks',
  displayName: 'Fireworks',
  enableReasoning: true,
  usageDisplay: 'auto',
  timeoutMs: 15_000,
})

const REF_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/
const ID_PATTERN = /^[A-Za-z][A-Za-z0-9._-]{0,63}$/
const USAGE_MODES = new Set(['auto', 'always', 'off'])

function invalid(field, message) {
  const error = new Error(`Invalid Fireworks plugin configuration: ${field} ${message}`)
  error.code = 'fireworks/invalid-config'
  return error
}

/**
 * Validate raw plugin config and return a complete options object.
 * Unknown fields are ignored so future DSH row metadata does not break startup.
 * @param {unknown} raw
 */
export function readConfig(raw) {
  const source = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const apiKeyRef = source.apiKeyRef ?? DEFAULT_CONFIG.apiKeyRef
  if (typeof apiKeyRef !== 'string' || !REF_PATTERN.test(apiKeyRef)) {
    throw invalid('apiKeyRef', 'must be a POSIX-style credential reference such as FIREWORKS_API_KEY.')
  }
  const llmEntryId = source.llmEntryId ?? DEFAULT_CONFIG.llmEntryId
  if (typeof llmEntryId !== 'string' || llmEntryId.trim().length === 0 || llmEntryId.length > 128) {
    throw invalid('llmEntryId', 'must be a non-empty profile entry id.')
  }
  const providerId = source.providerId ?? DEFAULT_CONFIG.providerId
  if (typeof providerId !== 'string' || !ID_PATTERN.test(providerId)) {
    throw invalid('providerId', 'must be a short provider id such as fireworks.')
  }
  const displayName = source.displayName ?? DEFAULT_CONFIG.displayName
  if (typeof displayName !== 'string' || displayName.trim().length === 0 || displayName.length > 80) {
    throw invalid('displayName', 'must be a non-empty display name no longer than 80 characters.')
  }
  const enableReasoning = source.enableReasoning ?? DEFAULT_CONFIG.enableReasoning
  if (typeof enableReasoning !== 'boolean') {
    throw invalid('enableReasoning', 'must be true or false.')
  }
  const usageDisplay = source.usageDisplay ?? DEFAULT_CONFIG.usageDisplay
  if (typeof usageDisplay !== 'string' || !USAGE_MODES.has(usageDisplay)) {
    throw invalid('usageDisplay', 'must be auto, always, or off.')
  }
  const timeoutMs = source.timeoutMs ?? DEFAULT_CONFIG.timeoutMs
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1_000 || timeoutMs > 120_000) {
    throw invalid('timeoutMs', 'must be an integer between 1000 and 120000.')
  }
  return {
    apiKeyRef,
    llmEntryId: llmEntryId.trim(),
    providerId,
    displayName: displayName.trim(),
    enableReasoning,
    usageDisplay,
    timeoutMs,
  }
}
