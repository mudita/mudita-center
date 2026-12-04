/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { z } from "zod"

export const PreUpdateOsValidationPostRequestValidator = z.object({
  lang: z.string().min(1),
  updateFileSize: z.number().int().nonnegative(),
})

export type PreUpdateOsValidationPostRequest = z.infer<
  typeof PreUpdateOsValidationPostRequestValidator
>

const validationResultValidator = z.object({
  validated: z.boolean(),
  message: z.string().optional(),
})

export const PreUpdateOsValidationPostResponseValidator = z.object({
  battery: validationResultValidator.extend({
    minPercentage: z.number().optional(),
  }),
  storage: validationResultValidator.extend({
    minSpace: z.number().optional(),
  }),
})

export type PreUpdateOsValidation = z.infer<
  typeof PreUpdateOsValidationPostResponseValidator
>

export const buildPreUpdateOsValidationPostRequest = (
  req: PreUpdateOsValidationPostRequest
) =>
  ({
    endpoint: "PRE_UPDATE_OS_VALIDATION",
    method: "POST",
    body: req,
  }) as const
