/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { FirmwareChannels } from "./firmware-releases"

// Channels shown one by one; the prefixed ones (one per branch or QA scenario) are grouped.
const SINGLE_CHANNELS = ["production", "test-production", "daily"]
const CHANNEL_GROUPS = ["dev-", "qa-"]

export interface FirmwareChannelTab {
  // A channel name, or a prefix ending with "-" for a group.
  id: string
  label: string
  // Channels of the tab that have the product.
  channels: string[]
  // Number of versions of the product in the tab.
  versions: number
}

export const isChannelGroup = (id: string) => CHANNEL_GROUPS.includes(id)

// What a tab counts: all versions, or only those with a flashing image.
export type FirmwareChannelCount = "versions" | "images"

export const getFirmwareChannelTabs = (
  data: FirmwareChannels | undefined,
  product: string,
  count: FirmwareChannelCount = "versions"
): FirmwareChannelTab[] => {
  const channels = Object.entries(data?.channels ?? {})
    .filter(([, products]) => products[product])
    .map(([name, products]) => ({
      name,
      versions: products[product][count] ?? 0,
    }))
    .filter((channel) => count === "versions" || channel.versions > 0)
    .sort((a, b) => a.name.localeCompare(b.name))

  const single = SINGLE_CHANNELS.map((name) => {
    const channel = channels.find((item) => item.name === name)
    return {
      id: name,
      label: name,
      channels: channel ? [name] : [],
      versions: channel?.versions ?? 0,
    }
  })
  const groups = CHANNEL_GROUPS.map((prefix) => {
    const members = channels.filter((item) => item.name.startsWith(prefix))
    return {
      id: prefix,
      label: `${prefix}*`,
      channels: members.map((item) => item.name),
      versions: members.reduce((sum, item) => sum + item.versions, 0),
    }
  })
  return [...single, ...groups]
}
