/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

/** What mcd reads from a firmware package before publishing it. */
export interface ImageInfo {
  version: string
  buildNumber?: number
  minBootloaderVersion?: string
  encrypted?: boolean
  keyId?: number
  /** Source commit of the build, when the package records it. */
  commit?: string
  /** Bootloader version bundled in the package. */
  bootloaderVersion?: string
}

export interface ProductDefinition {
  /** Value of `platform` in the release manifest. */
  platform: string
  /** Reads and validates the package; products without it need --version. */
  inspectImage?: (data: Buffer) => ImageInfo
}
