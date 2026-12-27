/**
 * Cordis service wrapper: exposes the pure Fireworks controller through the
 * Typert Remote namespace registered by the Host plugin.
 */

import { RemoteError, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import { FireworksApiError } from './api.js'
import { FireworksController, FireworksPluginError } from './controller.js'

/**
 * Convert controller/API failures into the wire failure type while preserving
 * stable codes and keeping credentials out of every message.
 */
export function toRemoteError(error) {
  if (error instanceof RemoteError) return error
  if (error instanceof FireworksPluginError) {
    return new RemoteError(error.code, error.message, error.details ?? {}, { cause: error })
  }
  if (error instanceof FireworksApiError) {
    return new RemoteError(`fireworks/${error.code}`, error.message, {
      status: error.status,
      retryable: error.retryable,
      ...(error.details ?? {}),
    }, { cause: error })
  }
  return new RemoteError('fireworks/internal', 'Fireworks plugin failed unexpectedly.', {})
}

/** Service key shared with descriptors and the Client. */
export const SERVICE_NAME = 'fireworks'

export class FireworksService extends TypertRemoteService {
  /**
   * @param {import('@deepseek-ai/cordis').Context} ctx
   * @param {{ config: Record<string, any>, fetchImpl?: typeof fetch, origin?: string, now?: () => Date }} options
   */
  constructor(ctx, options) {
    super(ctx, SERVICE_NAME)
    this.options = options
    this.controller = new FireworksController({
      ctx,
      config: options.config,
      ...(options.fetchImpl === undefined ? {} : { fetchImpl: options.fetchImpl }),
      ...(options.origin === undefined ? {} : { origin: options.origin }),
      ...(options.now === undefined ? {} : { now: options.now }),
    })
  }

  async run(operation) {
    try {
      return await operation()
    } catch (error) {
      throw toRemoteError(error)
    }
  }

  status() {
    return this.run(() => this.controller.status())
  }

  connect(input) {
    return this.run(() => this.controller.connect(input))
  }

  usage(input = {}) {
    return this.run(() => this.controller.usage(input))
  }

  models(input = {}) {
    return this.run(() => this.controller.models(input))
  }

  selectModel(input) {
    return this.run(() => this.controller.selectModel(input))
  }

  setModelVisibility(input) {
    return this.run(() => this.controller.setModelVisibility(input))
  }
}
