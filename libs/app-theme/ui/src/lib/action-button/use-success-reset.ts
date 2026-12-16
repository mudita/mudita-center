/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { useEffect, useEffectEvent } from "react"

export const SUCCESS_RESET_DELAY = 3000

interface Params {
  /** Whether the action has just succeeded. */
  isSuccess: boolean
  /** Brings the action back to its idle state, e.g. `mutation.reset`. */
  reset: VoidFunction
  /** How long the success state stays visible, in milliseconds. */
  delay?: number
}

/**
 * Calls `reset` once the success state has been visible for `delay`
 * milliseconds. The timer is cleared when the success state ends earlier
 * or the component unmounts.
 */
export const useSuccessReset = ({
  isSuccess,
  reset,
  delay = SUCCESS_RESET_DELAY,
}: Params) => {
  const onTimeout = useEffectEvent(() => {
    reset()
  })

  useEffect(() => {
    if (!isSuccess) {
      return
    }
    const timeout = setTimeout(onTimeout, delay)
    return () => {
      clearTimeout(timeout)
    }
  }, [isSuccess, delay])
}
