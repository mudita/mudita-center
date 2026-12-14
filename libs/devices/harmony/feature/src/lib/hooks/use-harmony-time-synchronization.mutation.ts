/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Harmony } from "devices/harmony/models"
import { synchronizeHarmonyTime } from "../api/synchronize-harmony-time"
import { useHarmonyTimeQuery } from "./use-harmony-time.query"
import { delayUntil } from "app-utils/common"

const mutationFn = async (device?: Harmony) => {
  if (!device) {
    throw new Error(
      "No device provided for useHarmonyTimeSynchronizationMutation"
    )
  }
  const response = await delayUntil(synchronizeHarmonyTime(device), 1000)
  if (response.ok) {
    return
  }
  throw response.status
}

export const useHarmonyTimeSynchronizationMutation = (device?: Harmony) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => mutationFn(device),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: useHarmonyTimeQuery.queryKey(device?.id),
      })
    },
    retry: 3,
    retryDelay: 250,
  })
}
useHarmonyTimeSynchronizationMutation.mutationFn = mutationFn
