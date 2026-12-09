/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { ExitCode, McdError } from "../errors"

export interface StoredObject {
  body: Buffer
  lastModified?: Date
  etag?: string
}

export interface ListedObject {
  key: string
  size: number
  lastModified?: Date
}

export interface PutOptions {
  contentType?: string
  /** Fails with ObjectExistsError when the key already exists. */
  ifNoneMatch?: boolean
  /** Fails with ObjectChangedError unless the key still has this ETag. */
  ifMatch?: string
  /** Small JSON files that change in place are not cached by clients. */
  noCache?: boolean
  /** Not publicly readable: indexes and locks. Manifests and packages read by the release server stay public. */
  private?: boolean
}

export class ObjectExistsError extends Error {
  constructor(readonly key: string) {
    super(`Object already exists: ${key}`)
    this.name = "ObjectExistsError"
  }
}

export class ObjectChangedError extends Error {
  constructor(readonly key: string) {
    super(`Object was changed by someone else: ${key}`)
    this.name = "ObjectChangedError"
  }
}

/** The credentials allow writing to the bucket but not deleting from it. */
export class DeleteDeniedError extends McdError {
  constructor(readonly keys: string[]) {
    super(
      `The AWS role is not allowed to delete objects (s3:DeleteObject), e.g. ${keys[0]}; ask DevOps for delete access outside v3/production/ and v3/test-production/`,
      ExitCode.NoPermission
    )
    this.name = "DeleteDeniedError"
  }
}

/** Access to the release bucket; implemented by S3 and by an in-memory store in tests. */
export interface ReleaseStorage {
  get(key: string): Promise<StoredObject | undefined>
  put(
    key: string,
    body: Buffer | string,
    options?: PutOptions
  ): Promise<{ etag?: string }>
  copy(sourceKey: string, targetKey: string): Promise<void>
  delete(keys: string[]): Promise<void>
  /** All objects under the prefix, recursively. */
  list(prefix: string): Promise<ListedObject[]>
  /** Direct sub-folders of the prefix, without the prefix and the trailing slash. */
  listFolders(prefix: string): Promise<string[]>
  publicUrl(key: string): string
}

export const getJson = async <T>(
  storage: ReleaseStorage,
  key: string
): Promise<T | undefined> => {
  const object = await storage.get(key)
  return object ? (JSON.parse(object.body.toString("utf8")) as T) : undefined
}

export const putJson = (
  storage: ReleaseStorage,
  key: string,
  value: unknown,
  options: PutOptions = {}
) =>
  storage.put(key, JSON.stringify(value, null, 2), {
    contentType: "application/json",
    ...options,
  })
