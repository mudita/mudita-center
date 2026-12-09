/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { ChannelKind, getChannelKind } from "./channels"
import { resolveVersion } from "./versions"

describe("getChannelKind", () => {
  it.each([
    ["production", ChannelKind.Production],
    ["test-production", ChannelKind.TestProduction],
    ["daily", ChannelKind.Daily],
    ["dev-ota-fix", ChannelKind.Dev],
    ["qa-rollback", ChannelKind.Qa],
  ])("recognises %s", (channel, kind) => {
    expect(getChannelKind(channel)).toBe(kind)
  })

  it.each(["Production", "dev_x", "dev--x", "nightly", "dev-", "a".repeat(49)])(
    "rejects %s",
    (channel) => {
      expect(() => getChannelKind(channel)).toThrow()
    }
  )
})

describe("resolveVersion", () => {
  const base = { existingVersions: [] as string[] }

  it("uses the header version in production and rejects pre-releases", () => {
    expect(
      resolveVersion({
        ...base,
        kind: ChannelKind.Production,
        headerVersion: "0.3.0",
      })
    ).toBe("0.3.0")
    expect(() =>
      resolveVersion({
        ...base,
        kind: ChannelKind.Production,
        headerVersion: "0.3.0",
        requestedVersion: "0.3.0-rc.1",
      })
    ).toThrow("no pre-release")
  })

  it("accepts release candidates in test-production when they match the header", () => {
    expect(
      resolveVersion({
        ...base,
        kind: ChannelKind.TestProduction,
        headerVersion: "0.3.0",
        requestedVersion: "0.3.0-rc.2",
      })
    ).toBe("0.3.0-rc.2")
    expect(() =>
      resolveVersion({
        ...base,
        kind: ChannelKind.TestProduction,
        headerVersion: "0.3.0",
        requestedVersion: "0.4.0-rc.1",
      })
    ).toThrow("does not match the version in the package")
    expect(() =>
      resolveVersion({
        ...base,
        kind: ChannelKind.TestProduction,
        headerVersion: "0.3.0",
        requestedVersion: "0.3.0-beta.1",
      })
    ).toThrow("X.Y.Z-rc.N")
  })

  it("publishes a pre-release package only under its own version", () => {
    expect(() =>
      resolveVersion({
        ...base,
        kind: ChannelKind.Production,
        headerVersion: "2.11.0-rc.1",
        requestedVersion: "2.11.0",
      })
    ).toThrow("does not match the version in the package")
    expect(() =>
      resolveVersion({
        ...base,
        kind: ChannelKind.Production,
        headerVersion: "2.11.0-rc.1",
      })
    ).toThrow("no pre-release")
    expect(() =>
      resolveVersion({
        ...base,
        kind: ChannelKind.TestProduction,
        headerVersion: "2.11.0-rc.1",
        requestedVersion: "2.11.0-rc.2",
      })
    ).toThrow("does not match the version in the package")
    expect(
      resolveVersion({
        ...base,
        kind: ChannelKind.TestProduction,
        headerVersion: "2.11.0-rc.1",
      })
    ).toBe("2.11.0-rc.1")
  })

  it("numbers dev builds after the highest existing build", () => {
    expect(
      resolveVersion({
        kind: ChannelKind.Dev,
        headerVersion: "0.3.0",
        suffix: "ota-fix",
        existingVersions: [
          "0.3.0-dev.ota-fix.2",
          "0.3.0-dev.ota-fix.10",
          "0.3.0-dev.5",
          "0.2.0-dev.ota-fix.40",
        ],
      })
    ).toBe("0.3.0-dev.ota-fix.11")
    expect(
      resolveVersion({
        kind: ChannelKind.Daily,
        headerVersion: "0.3.0",
        existingVersions: ["0.3.0-dev.5"],
      })
    ).toBe("0.3.0-dev.6")
  })

  it("uses a given build number and validates the suffix", () => {
    expect(
      resolveVersion({
        ...base,
        kind: ChannelKind.Dev,
        headerVersion: "0.3.0",
        build: 118,
      })
    ).toBe("0.3.0-dev.118")
    expect(() =>
      resolveVersion({
        ...base,
        kind: ChannelKind.Dev,
        headerVersion: "0.3.0",
        suffix: "Fix_1",
      })
    ).toThrow()
    expect(() =>
      resolveVersion({
        ...base,
        kind: ChannelKind.Dev,
        headerVersion: "0.3.0",
        suffix: "12",
      })
    ).toThrow()
  })

  it("rejects build metadata and dev options outside dev channels", () => {
    expect(() =>
      resolveVersion({
        ...base,
        kind: ChannelKind.Qa,
        requestedVersion: "0.3.0+5",
      })
    ).toThrow()
    expect(() =>
      resolveVersion({
        ...base,
        kind: ChannelKind.TestProduction,
        headerVersion: "0.3.0",
        suffix: "x",
      })
    ).toThrow("--suffix")
  })
})
