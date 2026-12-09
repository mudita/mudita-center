/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { getFirmwareChannelTabs } from "./firmware-channels"
import { FirmwareChannels } from "./firmware-releases"

const summary = (versions: number) => ({
  versions,
  latest: "1.0.0",
  updated_at: "2026-12-04T10:00:00Z",
})

const data: FirmwareChannels = {
  schema: 1,
  updated_at: "2026-12-04T10:00:00Z",
  channels: {
    production: { MuditaDeviceN: summary(3) },
    daily: { MuditaHarmony: summary(5) },
    "dev-ota-fix": { MuditaDeviceN: summary(2) },
    "dev-low-power": { MuditaDeviceN: summary(1) },
    "qa-rollback": { MuditaHarmony: summary(2) },
  },
}

describe("getFirmwareChannelTabs", () => {
  it("lists the fixed channels and groups the prefixed ones for a product", () => {
    expect(getFirmwareChannelTabs(data, "MuditaDeviceN")).toEqual([
      {
        id: "production",
        label: "production",
        channels: ["production"],
        versions: 3,
      },
      {
        id: "test-production",
        label: "test-production",
        channels: [],
        versions: 0,
      },
      { id: "daily", label: "daily", channels: [], versions: 0 },
      {
        id: "dev-",
        label: "dev-*",
        channels: ["dev-low-power", "dev-ota-fix"],
        versions: 3,
      },
      { id: "qa-", label: "qa-*", channels: [], versions: 0 },
    ])
  })

  it("returns empty tabs without data", () => {
    expect(
      getFirmwareChannelTabs(undefined, "MuditaDeviceN").every(
        (tab) => tab.channels.length === 0
      )
    ).toBe(true)
  })
})
