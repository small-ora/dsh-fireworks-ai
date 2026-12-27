import test from 'node:test'
import assert from 'node:assert/strict'
import {
  PACKAGE_NAME,
  SERVICE_NAME,
  fireworksDescriptors,
  fireworksRemote,
} from '../src/descriptors.js'

test('descriptor list is complete and internally consistent', () => {
  assert.equal(PACKAGE_NAME, 'dsh-fireworks-ai')
  assert.equal(SERVICE_NAME, 'fireworks')
  assert.deepEqual(fireworksDescriptors.map((row) => row.method), ['status', 'connect', 'usage', 'models', 'selectModel', 'setModelVisibility'])
  assert.equal(new Set(fireworksDescriptors.map((row) => row.id)).size, 6)
  assert.equal(fireworksRemote.package, PACKAGE_NAME)
  assert.equal(fireworksRemote.descriptors, fireworksDescriptors)
  for (const descriptor of fireworksDescriptors) {
    assert.equal(descriptor.service, SERVICE_NAME)
    assert.equal(descriptor.namespace, SERVICE_NAME)
    assert.equal(descriptor.invocation.kind, 'direct')
    assert.equal(descriptor.result.mode, 'strict')
    assert.equal(typeof descriptor.result.create().parse, 'function')
    for (const parameter of descriptor.parameters) {
      assert.equal(parameter.source, 'json')
      assert.equal(parameter.codec.mode, 'strict')
      assert.equal(typeof parameter.codec.create().parse, 'function')
    }
  }
})

test('connect input codec accepts optional key/account and rejects non-strings', () => {
  const codec = fireworksDescriptors.find((row) => row.method === 'connect').parameters[0].codec
  assert.deepEqual(codec.create().parse({}), {})
  assert.deepEqual(codec.create().parse({ apiKey: '  key  ', accountId: 'acct' }), { apiKey: '  key  ', accountId: 'acct' })
  assert.throws(() => codec.create().parse({ apiKey: 42 }), /apiKey/)
  assert.throws(() => codec.create().parse(null), /must be an object/)
  assert.throws(() => codec.create().parse([]), /must be an object/)
})

test('refresh and select codecs validate their inputs', () => {
  const refresh = fireworksDescriptors.find((row) => row.method === 'usage').parameters[0].codec
  assert.deepEqual(refresh.create().parse({}), { refresh: false })
  assert.deepEqual(refresh.create().parse({ refresh: true }), { refresh: true })
  assert.throws(() => refresh.create().parse({ refresh: 'true' }), /refresh/)
  const select = fireworksDescriptors.find((row) => row.method === 'selectModel').parameters[0].codec
  assert.deepEqual(select.create().parse({ modelId: 'accounts/fireworks/models/a' }), { modelId: 'accounts/fireworks/models/a' })
  assert.throws(() => select.create().parse({ modelId: '' }), /modelId/)
  assert.throws(() => select.create().parse({}), /modelId/)
})

test('visibility codec validates a non-empty unique id list', () => {
  const codec = fireworksDescriptors.find((row) => row.method === 'setModelVisibility').parameters[0].codec
  assert.deepEqual(codec.create().parse({ enabledModelIds: ['a', 'b'] }), { enabledModelIds: ['a', 'b'] })
  assert.throws(() => codec.create().parse({ enabledModelIds: [] }), /non-empty array/)
  assert.throws(() => codec.create().parse({ enabledModelIds: ['a', 1] }), /non-empty strings/)
  assert.throws(() => codec.create().parse({ enabledModelIds: 'a' }), /non-empty array/)
})

test('result codecs require object results', () => {
  for (const descriptor of fireworksDescriptors) {
    const parse = descriptor.result.create().parse
    assert.deepEqual(parse({ ok: true }), { ok: true })
    assert.throws(() => parse(null), /must be an object/)
    assert.throws(() => parse([]), /must be an object/)
  }
})
