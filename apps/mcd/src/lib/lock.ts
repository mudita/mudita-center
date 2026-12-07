/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { McdError } from "./errors"
import {
  ObjectChangedError,
  ObjectExistsError,
  putJson,
  ReleaseStorage,
} from "./storage/storage"

interface LockBody {
  owner: string
  operation: string
  created_at: string
  released_at?: string
}

export const LOCK_TTL_MS = 10 * 60_000

/**
 * Runs the operation while holding a lock object. The lock is never deleted, because the
 * publishing role may lack s3:DeleteObject: it is created with IfNoneMatch, released by
 * marking it as released, and acquired again with IfMatch on the released (or, after the
 * TTL, abandoned) object, so two publications to the same place never interleave.
 */
export const withLock = async <T>(
  storage: ReleaseStorage,
  key: string,
  lock: { owner: string; operation: string; now?: () => Date },
  operation: () => Promise<T>
): Promise<T> => {
  const now = lock.now ?? (() => new Date())
  const body: LockBody = {
    owner: lock.owner,
    operation: lock.operation,
    created_at: now().toISOString(),
  }
  const etag = await acquire(storage, key, body, now)

  try {
    return await operation()
  } finally {
    await release(
      storage,
      key,
      { ...body, released_at: now().toISOString() },
      etag
    )
  }
}

const release = async (
  storage: ReleaseStorage,
  key: string,
  body: LockBody,
  etag?: string
) => {
  try {
    await putJson(storage, key, body, {
      ifMatch: etag,
      noCache: true,
      private: true,
    })
  } catch (error) {
    // Taken over after the TTL by another run; the lock is no longer ours to release.
    if (!(error instanceof ObjectChangedError)) {
      throw error
    }
  }
}

const acquire = async (
  storage: ReleaseStorage,
  key: string,
  body: LockBody,
  now: () => Date
) => {
  try {
    return (
      await putJson(storage, key, body, {
        ifNoneMatch: true,
        noCache: true,
        private: true,
      })
    ).etag
  } catch (error) {
    if (!(error instanceof ObjectExistsError)) {
      throw error
    }
  }
  const existing = await storage.get(key)
  const holder = existing
    ? (JSON.parse(existing.body.toString("utf8")) as LockBody)
    : undefined
  const age = holder
    ? now().getTime() - new Date(holder.created_at).getTime()
    : Infinity
  const busy = () =>
    new McdError(
      `Another operation is in progress (${holder?.operation} by ${holder?.owner} since ${holder?.created_at}); try again later`
    )
  if (!existing || (!holder?.released_at && age < LOCK_TTL_MS)) {
    throw busy()
  }
  try {
    return (
      await putJson(storage, key, body, {
        ifMatch: existing.etag,
        noCache: true,
        private: true,
      })
    ).etag
  } catch (error) {
    if (error instanceof ObjectChangedError) {
      throw busy()
    }
    throw error
  }
}
