/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { McdError } from "../errors"
import { ReleaseStorage } from "./storage"

const readOnly = () => {
  throw new McdError(
    "This operation needs AWS credentials: pass --profile (see apps/mcd/README.md)"
  )
}

/**
 * Read-only access through public HTTPS reads, without AWS credentials. The bucket
 * cannot be listed publicly, so only known keys (manifests, indexes) can be read.
 */
export class PublicStorage implements ReleaseStorage {
  constructor(
    private readonly bucket: string,
    private readonly region: string
  ) {}

  async get(key: string) {
    const response = await fetch(this.publicUrl(key))
    if (response.status === 403 || response.status === 404) {
      return undefined
    }
    if (!response.ok) {
      throw new Error(`GET ${key} failed: HTTP ${response.status}`)
    }
    const lastModified = response.headers.get("last-modified")
    return {
      body: Buffer.from(await response.arrayBuffer()),
      lastModified: lastModified ? new Date(lastModified) : undefined,
    }
  }

  put = readOnly
  copy = readOnly
  delete = readOnly
  list = readOnly
  listFolders = readOnly

  publicUrl(key: string) {
    return `https://${this.bucket}.s3.${this.region}.amazonaws.com/${key
      .split("/")
      .map(encodeURIComponent)
      .join("/")}`
  }
}
