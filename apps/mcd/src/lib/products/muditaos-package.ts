/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import semver from "semver"
import { McdError } from "../errors"
import { ImageInfo } from "./product"

const BLOCK = 512
const VERSION_FILE = "version.json"

interface VersionJson {
  version?: { version?: string }
  git?: { git_commit?: string }
  bootloader?: { version?: string }
}

const readString = (block: Buffer, start: number, length: number) => {
  const field = block.subarray(start, start + length)
  const end = field.indexOf(0)
  return field.subarray(0, end < 0 ? length : end).toString("utf8")
}

/** The content of a top-level file in an uncompressed (ustar) tar archive. */
export const readTarFile = (data: Buffer, name: string): Buffer | undefined => {
  let offset = 0
  while (offset + BLOCK <= data.length) {
    const header = data.subarray(offset, offset + BLOCK)
    if (header.every((byte) => byte === 0)) {
      return undefined
    }
    const prefix = readString(header, 345, 155)
    const entry = [prefix, readString(header, 0, 100)]
      .filter(Boolean)
      .join("/")
      .replace(/^\.\//, "")
    const size = parseInt(readString(header, 124, 12).trim() || "0", 8)
    const start = offset + BLOCK
    if (entry === name) {
      return data.subarray(start, start + size)
    }
    offset = start + Math.ceil(size / BLOCK) * BLOCK
  }
  return undefined
}

/** Reads version.json from a MuditaOS update package (Harmony, Pure). */
export const inspectMuditaOsPackage = (data: Buffer): ImageInfo => {
  const file = readTarFile(data, VERSION_FILE)
  if (!file) {
    throw new McdError(
      `Not a MuditaOS update package: no ${VERSION_FILE} in the archive (use the *-Update.tar file, not the .tar.xz image)`
    )
  }
  let json: VersionJson
  try {
    json = JSON.parse(file.toString("utf8")) as VersionJson
  } catch {
    throw new McdError(`${VERSION_FILE} in the package is not valid JSON`)
  }
  const version = json.version?.version
  if (!version || !semver.valid(version)) {
    throw new McdError(
      `${VERSION_FILE} in the package has no valid version: ${String(version)}`
    )
  }
  return {
    version,
    commit: json.git?.git_commit,
    bootloaderVersion: json.bootloader?.version,
  }
}
