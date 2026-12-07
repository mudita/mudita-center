/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { AppResult, OsEnvironment } from "app-utils/models"
import {
  HarmonyMscFlashingProgress,
  HarmonyMscProcessState,
} from "devices/harmony-msc/models"
import {
  getMscFlashDetails,
  GetMscFlashDetailsParams,
} from "../../api/get-msc-flash-details"
import { downloadFlashingFiles } from "../download-flashing-files"
import { unpackFlashingImage } from "../unpack-flashing-image"
import { postFlash } from "../../api/post-flash"
import { flashHarmonyMscRunStep } from "./flash-harmony-msc-run-step"
import { flashHarmonyMscParams } from "./flash-harmony-msc.types"
import { flashHarmonyCompletionFlow } from "./flash-harmony-completion-flow"
import { clearDownloadedFiles } from "../clear-downloaded-files"
import { copyDeveloperFlashImage } from "../copy-developer-flash-image"

export const flashHarmonyMsc = async (
  params: flashHarmonyMscParams
): Promise<AppResult> => {
  await clearDownloadedFiles()

  const getMscFlashDetailsParams: GetMscFlashDetailsParams = {
    product: "MscHarmony",
    environment: OsEnvironment.Production,
  }

  const getMscFlashDetailsResult = await flashHarmonyMscRunStep({
    state: HarmonyMscProcessState.GettingFilesDetails,
    progress: HarmonyMscFlashingProgress.GettingFilesDetails,
    task: () => getMscFlashDetails(getMscFlashDetailsParams, params.signal),
    ...params,
  })

  if (!getMscFlashDetailsResult.ok) {
    return getMscFlashDetailsResult
  }

  let mscFlashDetails = getMscFlashDetailsResult.data

  const downloadFlashingFilesResult = await flashHarmonyMscRunStep({
    state: HarmonyMscProcessState.DownloadingFiles,
    progress: HarmonyMscFlashingProgress.DownloadingFiles,
    task: async () => {
      // Developer tools: a local image replaces the released one; the scripts are downloaded.
      const developerImage = await copyDeveloperFlashImage(params.signal)
      if (!developerImage.ok) {
        return developerImage
      }
      if (developerImage.data) {
        mscFlashDetails = {
          ...mscFlashDetails,
          image: { ...mscFlashDetails.image, name: developerImage.data },
        }
        return downloadFlashingFiles(mscFlashDetails.scripts, params.signal)
      }
      return downloadFlashingFiles(
        [mscFlashDetails.image, ...mscFlashDetails.scripts],
        params.signal
      )
    },
    ...params,
  })

  if (!downloadFlashingFilesResult.ok) {
    return downloadFlashingFilesResult
  }

  const unpackFlashingImageResult = await flashHarmonyMscRunStep({
    state: HarmonyMscProcessState.UnpackingFiles,
    progress: HarmonyMscFlashingProgress.UnpackingFiles,
    task: () => unpackFlashingImage(mscFlashDetails, params.signal),
    ...params,
  })

  if (!unpackFlashingImageResult.ok) {
    return unpackFlashingImageResult
  }

  const flashDeviceResult = await flashHarmonyMscRunStep({
    state: HarmonyMscProcessState.FlashingProcess,
    progress: HarmonyMscFlashingProgress.FlashingProcess,
    task: () => postFlash(params.device, unpackFlashingImageResult.data),
    ...params,
  })

  if (!flashDeviceResult.ok) {
    return flashDeviceResult
  }

  const result = await flashHarmonyCompletionFlow(params)

  if (result.ok) {
    await clearDownloadedFiles()
  }

  return result
}
