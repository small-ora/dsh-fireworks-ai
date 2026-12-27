/**
 * Manual Typert descriptors for the `fireworks` Remote namespace.
 *
 * The Host and Client halves share these exact shapes; keeping them in one
 * module prevents the browser from calling a method the Host does not expose.
 */

export const PACKAGE_NAME = 'dsh-fireworks-ai'
export const SERVICE_NAME = 'fireworks'

function codec(typeSymbol, parse) {
  return {
    mode: 'strict',
    typeSymbol,
    schema: { parse },
    create: () => ({ parse }),
  }
}

function assertObject(value, label) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object`)
  }
  return value
}

function parseOptionalString(value, field, max = 512) {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || value.length > max) throw new TypeError(`${field} must be a string`)
  return value
}

function parseConnectInput(value) {
  const row = assertObject(value, 'Fireworks connect input')
  return {
    ...(row.apiKey === undefined ? {} : { apiKey: parseOptionalString(row.apiKey, 'apiKey', 1024) }),
    ...(row.accountId === undefined ? {} : { accountId: parseOptionalString(row.accountId, 'accountId', 128) }),
  }
}

function parseRefreshInput(value) {
  const row = assertObject(value, 'Fireworks refresh input')
  if (row.refresh !== undefined && typeof row.refresh !== 'boolean') throw new TypeError('refresh must be a boolean')
  return { refresh: row.refresh === true }
}

function parseSelectInput(value) {
  const row = assertObject(value, 'Fireworks model selection')
  if (typeof row.modelId !== 'string' || row.modelId.length === 0 || row.modelId.length > 512) {
    throw new TypeError('modelId must be a non-empty string')
  }
  return { modelId: row.modelId }
}

function parseVisibilityInput(value) {
  const row = assertObject(value, 'Fireworks model visibility')
  if (!Array.isArray(row.enabledModelIds) || row.enabledModelIds.length === 0 || row.enabledModelIds.length > 500) {
    throw new TypeError('enabledModelIds must be a non-empty array of model ids')
  }
  for (const id of row.enabledModelIds) {
    if (typeof id !== 'string' || id.length === 0 || id.length > 512) {
      throw new TypeError('enabledModelIds entries must be non-empty strings')
    }
  }
  return { enabledModelIds: [...row.enabledModelIds] }
}

function parseObjectResult(value, label) {
  return assertObject(value, label)
}

const connectInput = codec('dsh-fireworks-ai#ConnectInput', parseConnectInput)
const refreshInput = codec('dsh-fireworks-ai#RefreshInput', parseRefreshInput)
const selectInput = codec('dsh-fireworks-ai#SelectInput', parseSelectInput)
const visibilityInput = codec('dsh-fireworks-ai#VisibilityInput', parseVisibilityInput)
const statusResult = codec('dsh-fireworks-ai#Status', (value) => parseObjectResult(value, 'Fireworks status'))
const connectResult = codec('dsh-fireworks-ai#ConnectResult', (value) => parseObjectResult(value, 'Fireworks connect result'))
const usageResult = codec('dsh-fireworks-ai#Usage', (value) => parseObjectResult(value, 'Fireworks usage'))
const modelsResult = codec('dsh-fireworks-ai#Models', (value) => parseObjectResult(value, 'Fireworks models'))
const selectResult = codec('dsh-fireworks-ai#SelectResult', (value) => parseObjectResult(value, 'Fireworks selection result'))
const visibilityResult = codec('dsh-fireworks-ai#VisibilityResult', (value) => parseObjectResult(value, 'Fireworks visibility result'))

/** The complete descriptor list registered on the Host and mounted by the Client. */
export const fireworksDescriptors = [
  {
    id: `${PACKAGE_NAME}#${SERVICE_NAME}/status`,
    service: SERVICE_NAME,
    namespace: SERVICE_NAME,
    method: 'status',
    invocation: { kind: 'direct' },
    parameters: [],
    result: statusResult,
  },
  {
    id: `${PACKAGE_NAME}#${SERVICE_NAME}/connect`,
    service: SERVICE_NAME,
    namespace: SERVICE_NAME,
    method: 'connect',
    invocation: { kind: 'direct' },
    parameters: [{ name: 'input', wire: 'input', source: 'json', codec: connectInput }],
    result: connectResult,
  },
  {
    id: `${PACKAGE_NAME}#${SERVICE_NAME}/usage`,
    service: SERVICE_NAME,
    namespace: SERVICE_NAME,
    method: 'usage',
    invocation: { kind: 'direct' },
    parameters: [{ name: 'input', wire: 'input', source: 'json', codec: refreshInput }],
    result: usageResult,
  },
  {
    id: `${PACKAGE_NAME}#${SERVICE_NAME}/models`,
    service: SERVICE_NAME,
    namespace: SERVICE_NAME,
    method: 'models',
    invocation: { kind: 'direct' },
    parameters: [{ name: 'input', wire: 'input', source: 'json', codec: refreshInput }],
    result: modelsResult,
  },
  {
    id: `${PACKAGE_NAME}#${SERVICE_NAME}/selectModel`,
    service: SERVICE_NAME,
    namespace: SERVICE_NAME,
    method: 'selectModel',
    invocation: { kind: 'direct' },
    parameters: [{ name: 'input', wire: 'input', source: 'json', codec: selectInput }],
    result: selectResult,
  },
  {
    id: `${PACKAGE_NAME}#${SERVICE_NAME}/setModelVisibility`,
    service: SERVICE_NAME,
    namespace: SERVICE_NAME,
    method: 'setModelVisibility',
    invocation: { kind: 'direct' },
    parameters: [{ name: 'input', wire: 'input', source: 'json', codec: visibilityInput }],
    result: visibilityResult,
  },
]

/** Client-side contribution mounted through `ctx.remote.$mount()`. */
export const fireworksRemote = {
  package: PACKAGE_NAME,
  descriptors: fireworksDescriptors,
}
