/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import semver from "semver"
import { AppFileSystem } from "app-utils/renderer"

// Packages picked from disk in developer tools. The version is read from the package, as the
// mcd CLI does (apps/mcd/src/lib/products), so a file is installed under its real version.

export interface FirmwareFileInfo {
  version: string
  minBootloaderVersion?: string
}

export class FirmwareFileError extends Error {}

const TAR_BLOCK = 512

const decodeText = (bytes: Uint8Array) =>
  new TextDecoder().decode(bytes).replace(/\0.*$/s, "")

/** A ustar header block: entry name and size, or undefined at the end of the archive. */
export const parseTarHeader = (block: Uint8Array) => {
  if (block.length < TAR_BLOCK || block.every((byte) => byte === 0)) {
    return undefined
  }
  const name = decodeText(block.subarray(0, 100))
  const prefix = decodeText(block.subarray(345, 500))
  const size = parseInt(decodeText(block.subarray(124, 136)).trim() || "0", 8)
  const fullName = (prefix ? `${prefix}/${name}` : name).replace(/^\.\//, "")
  return { name: fullName, size }
}

/** The version.json of a MuditaOS update package (Harmony, Pure). */
export const parseMuditaOsVersionJson = (text: string): FirmwareFileInfo => {
  let json: { version?: { version?: string } }
  try {
    json = JSON.parse(text)
  } catch {
    throw new FirmwareFileError("version.json in the package is not valid JSON")
  }
  const version = json.version?.version
  if (!version || !semver.valid(version)) {
    throw new FirmwareFileError(
      "version.json in the package has no valid version"
    )
  }
  return { version }
}

// Layout of the Device N image header, as checked by its bootloader; the same checks as
// inspectDeviceNImage in apps/mcd/src/lib/products/device-n-image.ts.
const DEVICE_N_HEADER_OFFSET = 0x400
const DEVICE_N_HEADER_SIZE = 256
const DEVICE_N_HEADER_MAGIC = 0x48493342
const DEVICE_N_HEADER_VERSION = 1
const DEVICE_N_PRODUCT_ID = 0x334c4542
const DEVICE_N_CRC_OFFSET = DEVICE_N_HEADER_SIZE - 4

const CRC32_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index
  for (let bit = 0; bit < 8; bit++) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
  }
  return value >>> 0
})

/** CRC-32 as computed by zlib (and the bootloader). */
export const crc32 = (bytes: Uint8Array) => {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc = CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

const formatFwuVersion = (value: number) =>
  `${(value >>> 24) & 0xff}.${(value >>> 16) & 0xff}.${value & 0xffff}`

/** The header of a Device N image (256 bytes at offset 0x400) of a file of the given size. */
export const parseDeviceNHeader = (
  header: Uint8Array,
  fileSize: number
): FirmwareFileInfo => {
  if (header.length < DEVICE_N_HEADER_SIZE) {
    throw new FirmwareFileError("Not a Device N package: the file is too small")
  }
  const view = new DataView(header.buffer, header.byteOffset, header.length)
  if (view.getUint32(0, true) !== DEVICE_N_HEADER_MAGIC) {
    throw new FirmwareFileError("Not a Device N package: no image header")
  }
  if (
    view.getUint16(4, true) !== DEVICE_N_HEADER_VERSION ||
    view.getUint16(6, true) !== DEVICE_N_HEADER_SIZE
  ) {
    throw new FirmwareFileError("Unsupported Device N image header")
  }
  if (
    view.getUint32(DEVICE_N_CRC_OFFSET, true) !==
    crc32(header.subarray(0, DEVICE_N_CRC_OFFSET))
  ) {
    throw new FirmwareFileError("Corrupted Device N package: bad header CRC")
  }
  if (view.getUint32(20, true) !== DEVICE_N_PRODUCT_ID) {
    throw new FirmwareFileError("The package is for another product")
  }
  if (view.getUint32(8, true) > fileSize) {
    throw new FirmwareFileError(
      "Truncated Device N package: the file is smaller than its header declares"
    )
  }
  return {
    version: formatFwuVersion(view.getUint32(28, true)),
    minBootloaderVersion: formatFwuVersion(view.getUint32(36, true)),
  }
}

const fromBase64 = (data: string) =>
  Uint8Array.from(atob(data), (char) => char.charCodeAt(0))

// Bytes of a file picked in a file dialog; offset must be a multiple of size.
const readBytes = async (filePath: string, offset: number, size: number) => {
  const result = await AppFileSystem.readFileChunk({
    absolute: true,
    fileAbsolutePath: filePath,
    chunkSize: size,
    chunkNo: offset / size,
  })
  if (!result.ok) {
    throw new FirmwareFileError("The file could not be read")
  }
  return fromBase64(result.data)
}

const getFileSize = async (filePath: string) => {
  const stats = await AppFileSystem.fileStats({
    absolute: true,
    fileAbsolutePath: filePath,
  })
  if (!stats.ok) {
    throw new FirmwareFileError("The file could not be read")
  }
  return stats.data.size
}

/** Reads version.json from a MuditaOS update package without loading the whole archive. */
export const inspectMuditaOsFile = async (
  filePath: string
): Promise<FirmwareFileInfo & { size: number }> => {
  const size = await getFileSize(filePath)
  let offset = 0
  while (offset + TAR_BLOCK <= size) {
    const entry = parseTarHeader(await readBytes(filePath, offset, TAR_BLOCK))
    if (!entry) {
      break
    }
    offset += TAR_BLOCK
    if (entry.name === "version.json") {
      const blocks = Math.ceil(entry.size / TAR_BLOCK)
      const chunks: Uint8Array[] = []
      for (let block = 0; block < blocks; block++) {
        chunks.push(
          await readBytes(filePath, offset + block * TAR_BLOCK, TAR_BLOCK)
        )
      }
      const content = new Uint8Array(blocks * TAR_BLOCK)
      chunks.forEach((chunk, index) => content.set(chunk, index * TAR_BLOCK))
      return {
        ...parseMuditaOsVersionJson(
          new TextDecoder().decode(content.subarray(0, entry.size))
        ),
        size,
      }
    }
    offset += Math.ceil(entry.size / TAR_BLOCK) * TAR_BLOCK
  }
  throw new FirmwareFileError(
    "Not a MuditaOS update package: no version.json (use the *-Update.tar file, not the .tar.xz image)"
  )
}

/** Reads the version from the header of a Device N image. */
export const inspectDeviceNFile = async (
  filePath: string
): Promise<FirmwareFileInfo & { size: number }> => {
  const size = await getFileSize(filePath)
  if (size < DEVICE_N_HEADER_OFFSET + DEVICE_N_HEADER_SIZE) {
    throw new FirmwareFileError("Not a Device N package: the file is too small")
  }
  const header = await readBytes(
    filePath,
    DEVICE_N_HEADER_OFFSET,
    DEVICE_N_HEADER_SIZE
  )
  return { ...parseDeviceNHeader(header, size), size }
}
