/** Register the Host-side Remote contribution once per plugin mount. */

import { PACKAGE_NAME, fireworksDescriptors } from './descriptors.js'

/**
 * Register descriptors through the optional Typert registry. The registration
 * is effect-owned, so unloading the plugin withdraws the namespace.
 * @param {import('@deepseek-ai/cordis').Context} ctx
 */
export function registerFireworksRemotes(ctx) {
  ctx.inject(['typert'], (scope) => {
    scope.effect(() => scope.typert.register({
      package: PACKAGE_NAME,
      face: 'host',
      schemas: [],
      model: { services: [], events: [], objects: [] },
      invocations: fireworksDescriptors,
    }))
  })
}
