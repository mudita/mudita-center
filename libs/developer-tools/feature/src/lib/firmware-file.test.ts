/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { TextDecoder, TextEncoder } from "node:util"

jest.mock("app-utils/renderer", () => ({ AppFileSystem: {} }))

// jsdom has no text codecs; the renderer (Chromium) has them.
Object.assign(globalThis, { TextDecoder, TextEncoder })

import {
  FirmwareFileError,
  parseDeviceNHeader,
  parseMuditaOsVersionJson,
  parseTarHeader,
} from "./firmware-file"

const tarHeader = (name: string, size: number) => {
  const block = new Uint8Array(512)
  block.set(new TextEncoder().encode(name), 0)
  block.set(new TextEncoder().encode(size.toString(8).padStart(11, "0")), 124)
  return block
}

const deviceNHeader = (version: number, productId = 0x334c4542) => {
  const header = new Uint8Array(256)
  const view = new DataView(header.buffer)
  view.setUint32(0, 0x48493342, true)
  view.setUint32(20, productId, true)
  view.setUint32(28, version, true)
  view.setUint32(36, (0 << 24) | (2 << 16) | 0, true)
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
      parseDeviceNHeader(deviceNHeader((0 << 24) | (2 << 16) | 1))
    ).toEqual({ version: "0.2.1", minBootloaderVersion: "0.2.0" })
  })

  it("rejects another product or a file without a header", () => {
    expect(() => parseDeviceNHeader(deviceNHeader(1, 0x1234))).toThrow(
      "another product"
    )
    expect(() => parseDeviceNHeader(new Uint8Array(256))).toThrow(
      "no image header"
    )
  })
})
