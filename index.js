/**
 * Host half of the Fireworks bundle.
 *
 * The plugin exposes one `fireworks` Remote namespace and merges a `fireworks`
 * provider route into the existing `@deepseek-ai/dsh-llm-pi-ai` entry. It does
 * not register a second pi-ai adapter: a second instance collides with the
 * first instance's configurable-provider directory.
 */

import { readConfig } from './src/config.js'
import { registerFireworksRemotes } from './src/remotes.js'
import { FireworksService } from './src/service.js'

export const name = 'dsh-fireworks-ai'

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {Record<string, unknown>} [rawConfig]
 */
export function apply(ctx, rawConfig = {}) {
  const config = readConfig(rawConfig)
  registerFireworksRemotes(ctx)
  ctx.plugin(FireworksService, { config })
}
