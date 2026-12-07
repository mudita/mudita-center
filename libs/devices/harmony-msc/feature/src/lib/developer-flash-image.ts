/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

// Developer tools: a Harmony image (*-image.tar.xz, or .tar.gz on Windows) flashed by the next
// MSC flashing instead of the released one, either a local file or a file published with mcd.
// It is used once.
export type DeveloperFlashImage =
  { path: string } | { url: string; name: string; size?: number }

let developerFlashImage: DeveloperFlashImage | undefined

export const setDeveloperFlashImage = (
  image: DeveloperFlashImage | undefined
) => {
  developerFlashImage = image
}

export const getDeveloperFlashImage = () => developerFlashImage

export const getDeveloperFlashImageName = (image: DeveloperFlashImage) =>
  "path" in image ? (image.path.split(/[\\/]/).pop() as string) : image.name
