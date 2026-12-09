/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import {
  DeleteDeniedError,
  ListedObject,
  ObjectChangedError,
  ObjectExistsError,
  PutOptions,
  ReleaseStorage,
  StoredObject,
} from "./storage"

/** In-memory release bucket for tests and dry runs. */
export class MemoryStorage implements ReleaseStorage {
  readonly objects = new Map<string, StoredObject>()
  /** Keys written with `private`, i.e. not publicly readable. */
  readonly privateKeys = new Set<string>()
  now = () => new Date()
  /** Simulates credentials without s3:DeleteObject. */
  deleteDenied = false
  private revision = 0

  async get(key: string) {
    const object = this.objects.get(key)
    return object ? { ...object, body: Buffer.from(object.body) } : undefined
  }

  async put(key: string, body: Buffer | string, options: PutOptions = {}) {
    if (options.ifNoneMatch && this.objects.has(key)) {
      throw new ObjectExistsError(key)
    }
    if (
      options.ifMatch !== undefined &&
      this.objects.get(key)?.etag !== options.ifMatch
    ) {
      throw new ObjectChangedError(key)
    }
    if (options.private) {
      this.privateKeys.add(key)
    } else {
      this.privateKeys.delete(key)
    }
    const etag = `"${++this.revision}"`
    this.objects.set(key, {
      body: Buffer.from(body),
      lastModified: this.now(),
      etag,
    })
    return { etag }
  }

  async copy(sourceKey: string, targetKey: string) {
    const source = this.objects.get(sourceKey)
    if (!source) {
      throw new Error(`No such object: ${sourceKey}`)
    }
    this.privateKeys.delete(targetKey)
    this.objects.set(targetKey, {
      body: Buffer.from(source.body),
      lastModified: this.now(),
      etag: `"${++this.revision}"`,
    })
  }

  async delete(keys: string[]) {
    if (this.deleteDenied && keys.length) {
      throw new DeleteDeniedError(keys)
    }
    keys.forEach((key) => this.objects.delete(key))
  }

  async list(prefix: string): Promise<ListedObject[]> {
    return [...this.objects.entries()]
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, object]) => ({
        key,
        size: object.body.length,
        lastModified: object.lastModified,
      }))
      .sort((a, b) => a.key.localeCompare(b.key))
  }

  async listFolders(prefix: string) {
    const folders = new Set<string>()
    for (const key of this.objects.keys()) {
      if (key.startsWith(prefix)) {
        const rest = key.slice(prefix.length)
        const slash = rest.indexOf("/")
        if (slash > 0) {
          folders.add(rest.slice(0, slash))
        }
      }
    }
    return [...folders].sort()
  }

  publicUrl(key: string) {
    return `memory://${key}`
  }

  keys() {
    return [...this.objects.keys()].sort()
  }
}
