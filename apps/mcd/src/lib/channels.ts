/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { McdError } from "./errors"

export enum ChannelKind {
  Production = "production",
  TestProduction = "test-production",
  Daily = "daily",
  Dev = "dev",
  Qa = "qa",
}

const MAX_CHANNEL_LENGTH = 48
const CHANNEL_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/
const PRODUCT_PATTERN = /^[A-Za-z0-9]+$/

const FIXED_CHANNELS: Record<string, ChannelKind> = {
  production: ChannelKind.Production,
  "test-production": ChannelKind.TestProduction,
  daily: ChannelKind.Daily,
}

export const getChannelKind = (channel: string): ChannelKind => {
  if (channel.length > MAX_CHANNEL_LENGTH || !CHANNEL_PATTERN.test(channel)) {
    throw new McdError(
      `Invalid channel "${channel}": use lowercase letters, digits and single dashes, at most ${MAX_CHANNEL_LENGTH} characters`
    )
  }
  const fixed = FIXED_CHANNELS[channel]
  if (fixed) {
    return fixed
  }
  if (channel.startsWith("dev-")) {
    return ChannelKind.Dev
  }
  if (channel.startsWith("qa-")) {
    return ChannelKind.Qa
  }
  throw new McdError(
    `Unknown channel "${channel}": use production, test-production, daily, dev-<name> or qa-<name>`
  )
}

export const assertProductName = (product: string) => {
  if (!PRODUCT_PATTERN.test(product)) {
    throw new McdError(
      `Invalid product "${product}": use letters and digits only`
    )
  }
}

/** Versions in these channels are never replaced once published. */
export const isImmutableChannel = (kind: ChannelKind) =>
  kind === ChannelKind.Production || kind === ChannelKind.TestProduction
