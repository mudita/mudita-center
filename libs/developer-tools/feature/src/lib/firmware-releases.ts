/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { AppHttp } from "app-utils/renderer"
import {
  getDeveloperReleasesUrl,
  getDeveloperToken,
} from "./developer-tools-config"

// Formats written by the mcd CLI (apps/mcd): v3/channels.json and v3/<channel>/<product>/index.json.
// The indexes are private in the bucket; developer-releases in mudita-center-server serves them
// to holders of a developer token and adds a public package URL to every version.

export interface FirmwareChannelProductSummary {
  latest?: string
  versions: number
  // Versions published with a flashing image (Harmony, Pure).
  images?: number
  updated_at: string
}

export interface FirmwareChannels {
  schema: number
  updated_at: string
  channels: Record<string, Record<string, FirmwareChannelProductSummary>>
}

export interface FirmwareVersionEntry {
  version: string
  // Folder of the files when it is not the version folder ("latest" for versions published before mcd).
  folder?: string
  file: string
  size: number
  // Not known for versions published before mcd.
  sha256?: string
  mandatory_versions: string[]
  published_at: string
  build?: {
    header_version?: string
    min_bootloader_version?: string
  }
  // The flashing image (MSC) published with the version, if any.
  image?: FirmwareImage
}

export interface FirmwareImage {
  file: string
  size: number
  sha256: string
}

export interface FirmwareChannelIndex {
  schema: number
  channel: string
  product: string
  latest?: string
  updated_at: string
  versions: (FirmwareVersionEntry & {
    url: string
    image?: FirmwareImage & { url: string }
  })[]
}

// A version as listed by developer tools, with the channel it comes from.
export interface FirmwareRelease extends FirmwareVersionEntry {
  channel: string
  url: string
  image?: FirmwareImage & { url: string }
  isLatest: boolean
}

// The server refused the developer token, or none is set.
export class DeveloperTokenError extends Error {
  constructor() {
    super("A valid developer token is required")
  }
}

const getJson = async <T>(params: Record<string, string> = {}): Promise<T> => {
  const token = getDeveloperToken()
  if (!token) {
    throw new DeveloperTokenError()
  }
  const response = await AppHttp.request<T>({
    method: "GET",
    url: getDeveloperReleasesUrl(),
    params,
    headers: { Authorization: `Bearer ${token}` },
  })
  if (response.ok) {
    return response.data
  }
  if (response.status === 401) {
    throw new DeveloperTokenError()
  }
  throw new Error(
    `Firmware releases could not be read (${response.status ?? "no response"})`
  )
}

export const getFirmwareChannels = () => getJson<FirmwareChannels>()

// Versions of a product in a channel, newest first.
export const getFirmwareChannelReleases = async (
  channel: string,
  product: string
): Promise<FirmwareRelease[]> => {
  const index = await getJson<FirmwareChannelIndex>({ channel, product })
  return index.versions.map((entry) => ({
    ...entry,
    channel,
    isLatest: entry.version === index.latest,
  }))
}
