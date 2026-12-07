/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { McdError } from "../errors"
import { createDeviceNImage } from "../test-utils/device-n-image"
import {
  formatFwuVersion,
  inspectDeviceNImage,
  parseFwuVersion,
} from "./device-n-image"

describe("inspectDeviceNImage", () => {
  it("reads the version, build and minimum bootloader from the header", () => {
    expect(
      inspectDeviceNImage(
        createDeviceNImage({
          version: "1.12.300",
          buildNumber: 42,
          minBootloaderVersion: "0.2.0",
          encrypted: true,
        })
      )
    ).toEqual({
      version: "1.12.300",
      buildNumber: 42,
      minBootloaderVersion: "0.2.0",
      encrypted: true,
      keyId: 0,
    })
  })

  it.each([
    ["a file that is too small", Buffer.alloc(100), "too small"],
    [
      "another file format",
      createDeviceNImage({ magic: 0x12345678 }),
      "bad header magic",
    ],
    [
      "a corrupted header",
      createDeviceNImage({ corruptCrc: true }),
      "bad header CRC",
    ],
    [
      "another product",
      createDeviceNImage({ productId: 0x1 }),
      "another product",
    ],
  ])("rejects %s", (_, image, message) => {
    expect(() => inspectDeviceNImage(image)).toThrow(McdError)
    expect(() => inspectDeviceNImage(image)).toThrow(message)
  })

  it("rejects a package shorter than the header declares", () => {
    const image = createDeviceNImage({ size: 2048 }).subarray(0, 1500)
    expect(() => inspectDeviceNImage(image)).toThrow("Truncated")
  })

  it("round-trips FWU version values", () => {
    expect(formatFwuVersion(parseFwuVersion("255.255.65535"))).toBe(
      "255.255.65535"
    )
    expect(parseFwuVersion("0.2.0")).toBe(0x00020000)
  })
})
