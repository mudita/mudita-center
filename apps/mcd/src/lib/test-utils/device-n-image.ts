/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { crc32 } from "node:zlib"
import {
  FLAG_ENCRYPTED,
  HEADER_MAGIC,
  HEADER_OFFSET,
  HEADER_SIZE,
  HEADER_VERSION,
  parseFwuVersion,
  PRODUCT_ID,
} from "../products/device-n-image"

interface TestImageOptions {
  version?: string
  buildNumber?: number
  minBootloaderVersion?: string
  encrypted?: boolean
  productId?: number
  magic?: number
  size?: number
  corruptCrc?: boolean
}

/** A Device N package with a valid header and a filler payload. */
export const createDeviceNImage = ({
  version = "0.2.0",
  buildNumber = 7,
  minBootloaderVersion = "0.2.0",
  encrypted = false,
  productId = PRODUCT_ID,
  magic = HEADER_MAGIC,
  size = HEADER_OFFSET + HEADER_SIZE + 64,
  corruptCrc = false,
}: TestImageOptions = {}) => {
  const image = Buffer.alloc(size, 0xab)
  const header = Buffer.alloc(HEADER_SIZE)
  header.writeUInt32LE(magic, 0)
  header.writeUInt16LE(HEADER_VERSION, 4)
  header.writeUInt16LE(HEADER_SIZE, 6)
  header.writeUInt32LE(size, 8)
  header.writeUInt32LE(productId, 20)
  header.writeUInt32LE(parseFwuVersion(version), 28)
  header.writeUInt32LE(buildNumber, 32)
  header.writeUInt32LE(parseFwuVersion(minBootloaderVersion), 36)
  header.writeUInt32LE(encrypted ? FLAG_ENCRYPTED : 0, 44)
  const checksum = crc32(header.subarray(0, HEADER_SIZE - 4))
  header.writeUInt32LE(corruptCrc ? checksum ^ 1 : checksum, HEADER_SIZE - 4)
  header.copy(image, HEADER_OFFSET)
  return image
}
