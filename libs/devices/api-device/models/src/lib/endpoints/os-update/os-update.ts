/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { z } from "zod"
import { emptyBodySchema } from "../common"

export interface OsUpdatePostRequest {
  path: string
  updateFileSize: number
  crc32: string
}

// Body sent to the device. TODO: the API contract names the size field `updateFileSize`,
// while the current device firmware expects `imageSize`; rename it here once the firmware
// API is aligned.
export const OsUpdatePostRequestValidator = z.object({
  path: z.string().min(1),
  imageSize: z.number().int().positive(),
  crc32: z.string().length(8),
})

export const OsUpdatePostResponseValidator = emptyBodySchema

export const OsUpdateErrorBodyValidator = z.object({
  error: z.string(),
})

export const buildOsUpdatePostRequest = ({
  path,
  updateFileSize,
  crc32,
}: OsUpdatePostRequest) =>
  ({
    endpoint: "OS_UPDATE",
    method: "POST",
    body: { path, imageSize: updateFileSize, crc32 },
  }) as const
