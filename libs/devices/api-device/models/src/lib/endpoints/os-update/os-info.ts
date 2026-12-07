/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { z } from "zod"

export const OsInfoGetRequestValidator = z.undefined().optional()

export const OsUpdateStatusValidator = z.object({
  state: z.string(),
  errorCode: z.number(),
  stagedVersion: z.string().nullable().optional(),
})

export type OsUpdateStatus = z.infer<typeof OsUpdateStatusValidator>

export const OsInfoGetResponseValidator = z.object({
  updatesPath: z.string().min(1),
  osVersion: z.string(),
  updateStrategy: z.enum(["restart", "no-restart"]),
  updateStatus: OsUpdateStatusValidator,
  bootloaderVersion: z.string().nullable().optional(),
  backupVersion: z.string().nullable().optional(),
})

export type OsInfo = z.infer<typeof OsInfoGetResponseValidator>

export const buildOsInfoGetRequest = () =>
  ({
    endpoint: "OS_INFO",
    method: "GET",
  }) as const

export enum OsUpdateResultGroup {
  Success = "success",
  Failed = "failed",
  NoResult = "no-result",
  InProgress = "in-progress",
}

// Any state that is not listed here is treated as "in progress", as the contract requires.
export const getOsUpdateResultGroup = (state: string): OsUpdateResultGroup => {
  switch (state) {
    case "install_confirmed":
      return OsUpdateResultGroup.Success
    case "rollback":
    case "install_failure":
    case "download_failed":
      return OsUpdateResultGroup.Failed
    case "idle":
      return OsUpdateResultGroup.NoResult
    default:
      return OsUpdateResultGroup.InProgress
  }
}
