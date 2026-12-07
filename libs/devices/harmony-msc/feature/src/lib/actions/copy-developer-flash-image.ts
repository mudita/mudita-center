/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { AppResult, AppResultFactory } from "app-utils/models"
import { AppFileSystem } from "app-utils/renderer"
import { getMscHarmonyLocation } from "../msc-harmony"
import {
  getDeveloperFlashImage,
  getDeveloperFlashImageName,
  setDeveloperFlashImage,
} from "../developer-flash-image"
import { downloadFlashingFiles } from "./download-flashing-files"

/**
 * Puts the image picked in developer tools in the flashing directory (copied from disk or
 * downloaded) and returns its name, or undefined when none was picked. It is used once.
 */
export const copyDeveloperFlashImage = async (
  signal?: AbortSignal
): Promise<AppResult<string | undefined>> => {
  const image = getDeveloperFlashImage()
  if (!image) {
    return AppResultFactory.success(undefined)
  }
  setDeveloperFlashImage(undefined)
  const name = getDeveloperFlashImageName(image)

  const result =
    "path" in image
      ? await AppFileSystem.cp({
          scopeSourcePath: { fileAbsolutePath: image.path, absolute: true },
          scopeDestinationPath: getMscHarmonyLocation(),
        })
      : await downloadFlashingFiles([image], signal)
  if (!result.ok) {
    return result
  }
  return AppResultFactory.success(name)
}
