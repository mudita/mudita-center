/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { z } from "zod"

// Restarts the Harmony in mass storage (MSC) mode, in which its system image can be flashed.
export const HarmonyRebootRequestValidator = z.object({
  rebootType: z.literal("msc"),
})

export const HarmonyRebootResponseValidator = z.unknown()
