/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { createHash } from "node:crypto"
import { basename } from "node:path"
import { McdError } from "./errors"
import { indexKey, LATEST, productPrefix, versionPrefix } from "./layout"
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
 * A version linked to files left in latest/ has no manifest of its own: it is found in the index.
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
  // The index is read with credentials (it may be private); it also has the sha256 of
  // packages published before mcd, whose manifests have none.
  const index = await getJson<ChannelIndex>(storage, indexKey(channel, product))
  const linked = release?.files?.tar
    ? undefined
    : index?.versions.find((entry) => entry.version === version && entry.folder)
  const location = release?.files?.tar
    ? { version: release.version, key: `${prefix}${release.files.tar}` }
    : linked
      ? {
          version: linked.version,
          key: `${productPrefix(channel, product)}${linked.folder}/${linked.file}`,
        }
      : undefined
  if (!location) {
    throw new McdError(
      `${product} ${version ?? "latest"} not found in ${channel}`
    )
  }
  const object = await storage.get(location.key)
  if (!object) {
    throw new McdError(`Package ${location.key} not found`)
  }
  const sha256 = createHash("sha256").update(object.body).digest("hex")
  const expected =
    release?.checksums?.sha256 ||
    index?.versions.find((entry) => entry.version === location.version)?.sha256
  if (expected && expected !== sha256) {
    throw new McdError(
      `Downloaded package sha256 ${sha256} differs from the published ${expected}`
    )
  }
  return {
    version: location.version,
    file: basename(location.key),
    data: object.body,
    sha256,
    checked: Boolean(expected),
  }
}
