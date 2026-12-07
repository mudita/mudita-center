/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import {
  CopyObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  ListObjectsV2CommandOutput,
  NoSuchKey,
  ObjectCannedACL,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3"
import { fromIni } from "@aws-sdk/credential-providers"
import {
  DeleteDeniedError,
  ListedObject,
  ObjectChangedError,
  ObjectExistsError,
  PutOptions,
  ReleaseStorage,
} from "./storage"

export interface S3StorageOptions {
  bucket: string
  region: string
  /** AWS CLI profile (e.g. an SSO profile); the default credential chain when not set. */
  profile?: string
}

// Packages are read by Mudita Center without credentials.
const ACL = ObjectCannedACL.public_read
const DELETE_BATCH = 1000

const encodeKey = (key: string) =>
  key.split("/").map(encodeURIComponent).join("/")

export class S3Storage implements ReleaseStorage {
  private readonly client: S3Client

  constructor(private readonly options: S3StorageOptions) {
    this.client = new S3Client({
      region: options.region,
      credentials: options.profile
        ? fromIni({ profile: options.profile })
        : undefined,
    })
  }

  async get(key: string) {
    try {
      const output = await this.client.send(
        new GetObjectCommand({ Bucket: this.options.bucket, Key: key })
      )
      const bytes = await output.Body?.transformToByteArray()
      return {
        body: Buffer.from(bytes ?? []),
        lastModified: output.LastModified,
        etag: output.ETag,
      }
    } catch (error) {
      if (error instanceof NoSuchKey) {
        return undefined
      }
      throw error
    }
  }

  async put(key: string, body: Buffer | string, options: PutOptions = {}) {
    try {
      const output = await this.client.send(
        new PutObjectCommand({
          Bucket: this.options.bucket,
          Key: key,
          Body: body,
          ACL: options.private ? undefined : ACL,
          ContentType: options.contentType ?? "application/octet-stream",
          CacheControl: options.noCache ? "no-cache" : undefined,
          IfNoneMatch: options.ifNoneMatch ? "*" : undefined,
          IfMatch: options.ifMatch,
        })
      )
      return { etag: output.ETag }
    } catch (error) {
      // 409: a concurrent conditional write to the same key won the race.
      const status =
        error instanceof S3ServiceException
          ? error.$metadata.httpStatusCode
          : undefined
      if (status === 412 || status === 409) {
        if (options.ifNoneMatch) {
          throw new ObjectExistsError(key)
        }
        if (options.ifMatch !== undefined) {
          throw new ObjectChangedError(key)
        }
      }
      throw error
    }
  }

  async copy(sourceKey: string, targetKey: string) {
    await this.client.send(
      new CopyObjectCommand({
        Bucket: this.options.bucket,
        Key: targetKey,
        CopySource: `${this.options.bucket}/${encodeKey(sourceKey)}`,
        ACL,
      })
    )
  }

  async delete(keys: string[]) {
    for (let start = 0; start < keys.length; start += DELETE_BATCH) {
      const batch = keys.slice(start, start + DELETE_BATCH)
      let output
      try {
        output = await this.client.send(
          new DeleteObjectsCommand({
            Bucket: this.options.bucket,
            Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
          })
        )
      } catch (error) {
        if (
          error instanceof S3ServiceException &&
          error.name === "AccessDenied"
        ) {
          throw new DeleteDeniedError(batch)
        }
        throw error
      }
      if (
        output.Errors?.length &&
        output.Errors.every((error) => error.Code === "AccessDenied")
      ) {
        throw new DeleteDeniedError(
          output.Errors.map((error) => error.Key ?? "")
        )
      }
      if (output.Errors?.length) {
        const [first] = output.Errors
        throw new Error(
          `Could not delete ${output.Errors.length} object(s), e.g. ${first.Key}: ${first.Code} ${first.Message}`
        )
      }
    }
  }

  async list(prefix: string): Promise<ListedObject[]> {
    const objects: ListedObject[] = []
    await this.paginate(prefix, undefined, (page) => {
      for (const item of page.Contents ?? []) {
        if (item.Key) {
          objects.push({
            key: item.Key,
            size: item.Size ?? 0,
            lastModified: item.LastModified,
          })
        }
      }
    })
    return objects
  }

  async listFolders(prefix: string) {
    const folders: string[] = []
    await this.paginate(prefix, "/", (page) => {
      for (const item of page.CommonPrefixes ?? []) {
        if (item.Prefix) {
          folders.push(item.Prefix.slice(prefix.length).replace(/\/$/, ""))
        }
      }
    })
    return folders.filter(Boolean).sort()
  }

  publicUrl(key: string) {
    return `https://${this.options.bucket}.s3.${this.options.region}.amazonaws.com/${encodeKey(key)}`
  }

  private async paginate(
    prefix: string,
    delimiter: string | undefined,
    onPage: (page: ListObjectsV2CommandOutput) => void
  ) {
    let continuationToken: string | undefined
    do {
      const page = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.options.bucket,
          Prefix: prefix,
          Delimiter: delimiter,
          ContinuationToken: continuationToken,
        })
      )
      onPage(page)
      continuationToken = page.IsTruncated
        ? page.NextContinuationToken
        : undefined
    } while (continuationToken)
  }
}
