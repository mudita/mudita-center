/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { createHash } from "node:crypto"
import { McdError } from "./errors"
import { indexKey, LATEST, versionPrefix } from "./layout"
import { ChannelIndex, ReleaseManifest } from "./manifest"
import { getJson, ReleaseStorage } from "./storage/storage"

export interface DownloadOptions {
  storage: ReleaseStorage
  channel: string
  product: string
  /** Default: the latest version of the channel. */
  version?: string
}

export interface DownloadedPackage {
  version: string
  file: string
  data: Buffer
  sha256: string
  /** False when neither the manifest nor the index has a checksum. */
  checked: boolean
}

/**
 * Reads a published package through its public manifest, so it works without credentials,
 * and checks it against the sha256 of the manifest or, with credentials, of the index.
 */
export const downloadPackage = async ({
  storage,
  channel,
  product,
  version,
}: DownloadOptions): Promise<DownloadedPackage> => {
  const prefix = versionPrefix(channel, product, version ?? LATEST)
  const manifest = await getJson<ReleaseManifest>(
    storage,
    `${prefix}manifest.json`
  )
  const release = manifest?.releases?.[0]
  if (!release?.files?.tar) {
    throw new McdError(
      `${product} ${version ?? "latest"} not found in ${channel}`
    )
  }
  const object = await storage.get(`${prefix}${release.files.tar}`)
  if (!object) {
    throw new McdError(`Package ${prefix}${release.files.tar} not found`)
  }
  const sha256 = createHash("sha256").update(object.body).digest("hex")
  // The index is read with credentials (it may be private); it also has the sha256 of
  // packages published before mcd, whose manifests have none.
  const index = await getJson<ChannelIndex>(storage, indexKey(channel, product))
  const expected =
    release.checksums?.sha256 ||
    index?.versions.find((entry) => entry.version === release.version)?.sha256
  if (expected && expected !== sha256) {
    throw new McdError(
      `Downloaded package sha256 ${sha256} differs from the published ${expected}`
    )
  }
  return {
    version: release.version,
    file: release.files.tar,
    data: object.body,
    sha256,
    checked: Boolean(expected),
  }
}
