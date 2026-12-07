/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { useQuery, useQueryClient } from "@tanstack/react-query"
import { setDeveloperToken } from "./developer-tools-config"
import {
  FirmwareRelease,
  getFirmwareChannelReleases,
  getFirmwareChannels,
} from "./firmware-releases"

const developerToolsQueryKeys = {
  all: ["developer-tools"] as const,
  channels: () => [...developerToolsQueryKeys.all, "channels"] as const,
  releases: (product: string, channels: string[]) =>
    [...developerToolsQueryKeys.all, "releases", product, channels] as const,
}

export const useFirmwareChannelsQuery = () => {
  return useQuery({
    queryKey: developerToolsQueryKeys.channels(),
    queryFn: getFirmwareChannels,
    retry: false,
  })
}

// Versions of a product in the given channels, newest first.
export const useFirmwareReleasesQuery = (
  product: string | undefined,
  channels: string[]
) => {
  return useQuery<FirmwareRelease[]>({
    queryKey: developerToolsQueryKeys.releases(product ?? "", channels),
    queryFn: async () => {
      const releases = await Promise.all(
        channels.map((channel) =>
          getFirmwareChannelReleases(channel, product as string)
        )
      )
      return releases
        .flat()
        .sort((a, b) => b.published_at.localeCompare(a.published_at))
    },
    enabled: Boolean(product) && channels.length > 0,
    retry: false,
  })
}

// Saves the developer token and reads the channels and versions again with it.
export const useSaveDeveloperToken = () => {
  const queryClient = useQueryClient()
  return (token: string) => {
    setDeveloperToken(token.trim())
    void queryClient.invalidateQueries({
      queryKey: developerToolsQueryKeys.all,
    })
  }
}
