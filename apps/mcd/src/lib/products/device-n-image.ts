/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { crc32 } from "node:zlib"
import { McdError } from "../errors"
import { ImageInfo } from "./product"

// Layout of the Device N image header, as checked by its bootloader.
export const HEADER_OFFSET = 0x400
export const HEADER_SIZE = 256
export const HEADER_MAGIC = 0x48493342
export const HEADER_VERSION = 1
export const PRODUCT_ID = 0x334c4542
export const FLAG_ENCRYPTED = 0x00000001

const FIELD = {
  magic: 0,
  headerVersion: 4,
  headerSize: 6,
  imageSize: 8,
  productId: 20,
  fwVersion: 28,
  buildNumber: 32,
  minBootloaderVersion: 36,
  flags: 44,
  keyId: 186,
  crc32: HEADER_SIZE - 4,
} as const

/** FWU version value (major << 24 | minor << 16 | patch) as X.Y.Z. */
export const formatFwuVersion = (value: number) =>
  `${(value >>> 24) & 0xff}.${(value >>> 16) & 0xff}.${value & 0xffff}`

export const parseFwuVersion = (version: string) => {
  const [major, minor, patch] = version.split(".").map(Number)
  return ((major << 24) | (minor << 16) | patch) >>> 0
}

export const inspectDeviceNImage = (data: Buffer): ImageInfo => {
  if (data.length < HEADER_OFFSET + HEADER_SIZE) {
    throw new McdError(
      `Image too small for a Device N package: ${data.length} B`
    )
  }
  const header = data.subarray(HEADER_OFFSET, HEADER_OFFSET + HEADER_SIZE)
  const magic = header.readUInt32LE(FIELD.magic)
  if (magic !== HEADER_MAGIC) {
    throw new McdError(
      `Not a Device N package: bad header magic 0x${magic.toString(16)}`
    )
  }
  const headerVersion = header.readUInt16LE(FIELD.headerVersion)
  const headerSize = header.readUInt16LE(FIELD.headerSize)
  if (headerVersion !== HEADER_VERSION || headerSize !== HEADER_SIZE) {
    throw new McdError(
      `Unsupported Device N header version ${headerVersion} / size ${headerSize}`
    )
  }
  if (
    header.readUInt32LE(FIELD.crc32) !== crc32(header.subarray(0, FIELD.crc32))
  ) {
    throw new McdError("Corrupted Device N package: bad header CRC")
  }
  const productId = header.readUInt32LE(FIELD.productId)
  if (productId !== PRODUCT_ID) {
    throw new McdError(
      `Package for another product: product id 0x${productId.toString(16)}`
    )
  }
  const imageSize = header.readUInt32LE(FIELD.imageSize)
  if (imageSize > data.length) {
    throw new McdError(
      `Truncated Device N package: header declares ${imageSize} B, file has ${data.length} B`
    )
  }

  return {
    version: formatFwuVersion(header.readUInt32LE(FIELD.fwVersion)),
    buildNumber: header.readUInt32LE(FIELD.buildNumber),
    minBootloaderVersion: formatFwuVersion(
      header.readUInt32LE(FIELD.minBootloaderVersion)
    ),
    encrypted: (header.readUInt32LE(FIELD.flags) & FLAG_ENCRYPTED) !== 0,
    keyId: header.readUInt16LE(FIELD.keyId),
  }
}
