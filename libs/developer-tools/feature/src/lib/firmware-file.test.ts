/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { TextDecoder, TextEncoder } from "node:util"
import { crc32 as zlibCrc32 } from "node:zlib"
import {
  crc32,
  FirmwareFileError,
  parseDeviceNHeader,
  parseMuditaOsVersionJson,
  parseTarHeader,
} from "./firmware-file"

jest.mock("app-utils/renderer", () => ({ AppFileSystem: {} }))

// jsdom has no text codecs; the renderer (Chromium) has them.
Object.assign(globalThis, { TextDecoder, TextEncoder })

const tarHeader = (name: string, size: number) => {
  const block = new Uint8Array(512)
  block.set(new TextEncoder().encode(name), 0)
  block.set(new TextEncoder().encode(size.toString(8).padStart(11, "0")), 124)
  return block
}

const IMAGE_SIZE = 4096

const deviceNHeader = (
  version: number,
  { productId = 0x334c4542, headerVersion = 1, imageSize = IMAGE_SIZE } = {}
) => {
  const header = new Uint8Array(256)
  const view = new DataView(header.buffer)
  view.setUint32(0, 0x48493342, true)
  view.setUint16(4, headerVersion, true)
  view.setUint16(6, 256, true)
  view.setUint32(8, imageSize, true)
  view.setUint32(20, productId, true)
  view.setUint32(28, version, true)
  view.setUint32(36, (0 << 24) | (2 << 16) | 0, true)
  view.setUint32(252, zlibCrc32(header.subarray(0, 252)), true)
  return header
}

describe("parseTarHeader", () => {
  it("reads the name and the octal size", () => {
    expect(parseTarHeader(tarHeader("./version.json", 1234))).toEqual({
      name: "version.json",
      size: 1234,
    })
  })

  it("ends at an empty block", () => {
    expect(parseTarHeader(new Uint8Array(512))).toBeUndefined()
  })
})

describe("parseMuditaOsVersionJson", () => {
  it("returns the version", () => {
    expect(
      parseMuditaOsVersionJson('{"version":{"version":"2.10.0"}}').version
    ).toBe("2.10.0")
  })

  it("rejects a file without a valid version", () => {
    expect(() => parseMuditaOsVersionJson('{"version":{}}')).toThrow(
      FirmwareFileError
    )
    expect(() => parseMuditaOsVersionJson("not json")).toThrow(
      FirmwareFileError
    )
  })
})

describe("parseDeviceNHeader", () => {
  it("returns the version and the minimum bootloader", () => {
    expect(
      parseDeviceNHeader(deviceNHeader((0 << 24) | (2 << 16) | 1), IMAGE_SIZE)
    ).toEqual({ version: "0.2.1", minBootloaderVersion: "0.2.0" })
  })

  it("rejects another product or a file without a header", () => {
    expect(() =>
      parseDeviceNHeader(deviceNHeader(1, { productId: 0x1234 }), IMAGE_SIZE)
    ).toThrow("another product")
    expect(() => parseDeviceNHeader(new Uint8Array(256), IMAGE_SIZE)).toThrow(
      "no image header"
    )
  })

  it("rejects an unsupported, corrupted or truncated image", () => {
    expect(() =>
      parseDeviceNHeader(deviceNHeader(1, { headerVersion: 2 }), IMAGE_SIZE)
    ).toThrow("Unsupported")
    const corrupted = deviceNHeader(1)
    corrupted[28] ^= 0xff
    expect(() => parseDeviceNHeader(corrupted, IMAGE_SIZE)).toThrow(
      "bad header CRC"
    )
    expect(() => parseDeviceNHeader(deviceNHeader(1), IMAGE_SIZE - 1)).toThrow(
      "Truncated"
    )
  })

  it("computes the CRC-32 of zlib", () => {
    const bytes = new TextEncoder().encode("123456789")
    expect(crc32(bytes)).toBe(0xcbf43926)
    expect(crc32(bytes)).toBe(zlibCrc32(bytes))
  })
})
