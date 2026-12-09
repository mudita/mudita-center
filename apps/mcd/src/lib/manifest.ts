/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

/** Extra data about a build; ignored by the release server. */
export interface BuildInfo {
  header_version?: string
  build_number?: number
  min_bootloader_version?: string
  encrypted?: boolean
  commit?: string
  branch?: string
  run_url?: string
  published_at: string
  published_by: string
}

/** Release entry in manifest.json, in the format read by v2-get-release. */
export interface ManifestRelease {
  version: string
  platform: string
  target: string
  options: string
  mandatory_versions: string[]
  files: { image: string; tar: string }
  checksums: { sha256: string }
  build?: BuildInfo
}

export interface ReleaseManifest {
  releases: ManifestRelease[]
}

export interface IndexEntry {
  version: string
  /**
   * Folder of the files under the product, when it is not the version folder: `latest` for
   * versions published before mcd whose files were left in latest/. Such a version is only
   * listed (Developer tools); it is never made latest, as it has no manifest of its own.
   */
  folder?: string
  file: string
  size: number
  /** Not known for versions linked to files published before mcd. */
  sha256?: string
  mandatory_versions: string[]
  published_at: string
  build?: BuildInfo
  /** The flashing image (mass storage) of the version, in the same folder as the package. */
  image?: IndexImage
}

export interface IndexImage {
  file: string
  size: number
  sha256?: string
}

/** v3/<channel>/<product>/index.json: the versions of a product in a channel. */
export interface ChannelIndex {
  schema: 1
  channel: string
  product: string
  latest: string | null
  updated_at: string
  versions: IndexEntry[]
}

export interface ChannelProductSummary {
  latest: string | null
  versions: number
  /** Versions with a flashing image. */
  images?: number
  updated_at: string
}

/** v3/channels.json: channels and products published with mcd. */
export interface ChannelsIndex {
  schema: 1
  updated_at: string
  channels: Record<string, Record<string, ChannelProductSummary>>
}

export const buildManifest = (release: ManifestRelease): ReleaseManifest => ({
  releases: [release],
})

export const emptyChannelIndex = (
  channel: string,
  product: string
): ChannelIndex => ({
  schema: 1,
  channel,
  product,
  latest: null,
  updated_at: new Date(0).toISOString(),
  versions: [],
})

export const emptyChannelsIndex = (): ChannelsIndex => ({
  schema: 1,
  updated_at: new Date(0).toISOString(),
  channels: {},
})
