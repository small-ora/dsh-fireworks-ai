import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fireworksDescriptors } from '../src/descriptors.js'

const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
const block = client.slice(client.indexOf('const DESCRIPTORS = ['), client.indexOf('const REMOTE ='))

function values(pattern) {
  return [...block.matchAll(pattern)].map((match) => match[1])
}

test('Host and Client descriptor lists expose the same methods and parameters', () => {
  const clientMethods = values(/\bmethod: '([^']+)'/g)
  const hostMethods = fireworksDescriptors.map((row) => row.method)
  assert.deepEqual(clientMethods, hostMethods)

  const clientIds = values(/\bid: `\$\{REMOTE_PACKAGE\}#([^`]+)`/g)
  const hostIds = fireworksDescriptors.map((row) => row.id.replace('dsh-fireworks-ai#', ''))
  assert.deepEqual(clientIds, hostIds)

  const clientServices = values(/\bservice: '([^']+)'/g)
  const clientNamespaces = values(/\bnamespace: '([^']+)'/g)
  assert.deepEqual(clientServices, fireworksDescriptors.map((row) => row.service))
  assert.deepEqual(clientNamespaces, fireworksDescriptors.map((row) => row.namespace))

  const clientWires = values(/\bwire: '([^']+)'/g)
  const hostWires = fireworksDescriptors.flatMap((row) => row.parameters.map((parameter) => parameter.wire))
  assert.deepEqual(clientWires, hostWires)

  const clientInputCodecs = values(/\bcodec: inputCodec\('([^']+)'\)/g)
  assert.equal(clientInputCodecs.length, fireworksDescriptors.reduce((count, row) => count + row.parameters.length, 0))
  const clientResultCodecs = values(/\bresult: resultCodec\('([^']+)'\)/g)
  assert.equal(clientResultCodecs.length, fireworksDescriptors.length)
})

test('Client descriptors are mounted and every codec is strict', () => {
  assert.match(client, /ctx\.remote\.\$mount\(REMOTE\)/)
  assert.ok((client.match(/mode: 'strict'/g) ?? []).length >= 2)
  for (const row of fireworksDescriptors) {
    assert.equal(row.result.mode, 'strict')
    assert.deepEqual(row.result.create().parse({}), {})
  }
  assert.match(client, /name: 'settings\.section'/)
  assert.match(client, /id: 'fireworks'/)
  assert.match(client, /conversation\.input\.right/)
  assert.match(client, /aria-haspopup/)
  assert.match(client, /role: 'dialog'/)
})
