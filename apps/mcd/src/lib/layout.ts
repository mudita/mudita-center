/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

/** Object keys of the release bucket layout read by the release server. */
export const ROOT = "v3"
export const CHANNELS_INDEX_KEY = `${ROOT}/channels.json`
export const CHANNELS_LOCK_KEY = `${ROOT}/.channels.lock`
export const LATEST = "latest"

/**
 * Whether channels.json and the channel indexes are written as private objects. developer-releases
 * in mudita-center-server reads them with its read-only key of the bucket. After a change, run
 * `release rewrite-indexes`: a file keeps its access until it is written again.
 */
export const PRIVATE_INDEXES = true

export const productPrefix = (channel: string, product: string) =>
  `${ROOT}/${channel}/${product}/`

export const versionPrefix = (
  channel: string,
  product: string,
  version: string
) => `${productPrefix(channel, product)}${version}/`

export const latestPrefix = (channel: string, product: string) =>
  versionPrefix(channel, product, LATEST)

export const indexKey = (channel: string, product: string) =>
  `${productPrefix(channel, product)}index.json`

export const lockKey = (channel: string, product: string) =>
  `${productPrefix(channel, product)}.lock`

export const packageFileName = (
  product: string,
  version: string,
  extension: string
) => `${product}-${version}${extension}`
