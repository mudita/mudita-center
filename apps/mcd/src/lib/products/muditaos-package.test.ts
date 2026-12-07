/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { createMuditaOsPackage } from "../test-utils/muditaos-package"
import { inspectMuditaOsPackage } from "./muditaos-package"

describe("inspectMuditaOsPackage", () => {
  it("reads the version, commit and bootloader version from version.json", () => {
    expect(inspectMuditaOsPackage(createMuditaOsPackage())).toEqual({
      version: "2.10.0",
      commit: "37123ca4",
      bootloaderVersion: "2.0.12",
    })
  })

  it("keeps a pre-release version", () => {
    expect(
      inspectMuditaOsPackage(createMuditaOsPackage({ version: "2.11.0-rc.1" }))
        .version
    ).toBe("2.11.0-rc.1")
  })

  it("rejects a file that is not an update package", () => {
    expect(() => inspectMuditaOsPackage(Buffer.from("not a tar"))).toThrow(
      /no version.json/
    )
  })

  it("rejects version.json without a valid version", () => {
    expect(() =>
      inspectMuditaOsPackage(createMuditaOsPackage({ versionJson: "{}" }))
    ).toThrow(/no valid version/)
  })
})
