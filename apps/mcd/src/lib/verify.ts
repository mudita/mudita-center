/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { createHash } from "node:crypto"
import { McdError } from "./errors"

interface ServerRelease {
  version: string
  file: { url: string; name: string; size: number }
  mandatoryVersions: string[]
}

export interface VerifyOptions {
  serverUrl: string
  channel: string
  product: string
  /** The version the server must return. */
  expectedVersion: string
  expectedFile: string
  expectedSha256: string
  /** Asks for this version instead of latest. */
  requestVersion?: string
  fetch?: typeof fetch
}

/** Checks that the release server returns the package and that its sha256 matches. */
export const verifyOnServer = async ({
  serverUrl,
  channel,
  product,
  expectedVersion,
  expectedFile,
  expectedSha256,
  requestVersion,
  fetch: fetchImpl = fetch,
}: VerifyOptions): Promise<ServerRelease> => {
  const query = new URLSearchParams({
    product,
    environment: channel,
    version: requestVersion ?? "latest",
  })
  const url = `${serverUrl.replace(/\/$/, "")}/v2-get-release/?${query}`
  const response = await fetchImpl(url)
  if (!response.ok) {
    throw new McdError(
      `Release server returned HTTP ${response.status} for ${url}`
    )
  }
  const release = (await response.json()) as ServerRelease
  if (
    release.version !== expectedVersion ||
    release.file?.name !== expectedFile
  ) {
    throw new McdError(
      `Release server returns ${release.version} (${release.file?.name}), expected ${expectedVersion} (${expectedFile})`
    )
  }
  const download = await fetchImpl(release.file.url)
  if (!download.ok) {
    throw new McdError(
      `Package download failed: HTTP ${download.status} for ${release.file.url}`
    )
  }
  const sha256 = createHash("sha256")
    .update(Buffer.from(await download.arrayBuffer()))
    .digest("hex")
  if (sha256 !== expectedSha256) {
    throw new McdError(
      `Downloaded package sha256 ${sha256} differs from the published ${expectedSha256}`
    )
  }
  return release
}
