/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

/**
 * @jest-environment jsdom
 */

import { renderHook } from "@testing-library/react"
import { SUCCESS_RESET_DELAY, useSuccessReset } from "./use-success-reset"

describe("useSuccessReset", () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it("does nothing while the action has not succeeded", () => {
    const reset = jest.fn()
    renderHook(() => useSuccessReset({ isSuccess: false, reset }))

    jest.advanceTimersByTime(SUCCESS_RESET_DELAY * 2)

    expect(reset).not.toHaveBeenCalled()
  })

  it("resets after the default delay of 3 seconds", () => {
    const reset = jest.fn()
    renderHook(() => useSuccessReset({ isSuccess: true, reset }))

    jest.advanceTimersByTime(SUCCESS_RESET_DELAY - 1)
    expect(reset).not.toHaveBeenCalled()

    jest.advanceTimersByTime(1)
    expect(reset).toHaveBeenCalledTimes(1)
  })

  it("uses a custom delay", () => {
    const reset = jest.fn()
    renderHook(() => useSuccessReset({ isSuccess: true, reset, delay: 500 }))

    jest.advanceTimersByTime(500)

    expect(reset).toHaveBeenCalledTimes(1)
  })

  it("does not reset when the success state ends earlier", () => {
    const reset = jest.fn()
    const { rerender } = renderHook(
      ({ isSuccess }) => useSuccessReset({ isSuccess, reset }),
      { initialProps: { isSuccess: true } }
    )

    jest.advanceTimersByTime(1000)
    rerender({ isSuccess: false })
    jest.advanceTimersByTime(SUCCESS_RESET_DELAY)

    expect(reset).not.toHaveBeenCalled()
  })

  it("does not reset after unmount", () => {
    const reset = jest.fn()
    const { unmount } = renderHook(() =>
      useSuccessReset({ isSuccess: true, reset })
    )

    unmount()
    jest.advanceTimersByTime(SUCCESS_RESET_DELAY)

    expect(reset).not.toHaveBeenCalled()
  })

  it("does not restart the timer when reset changes identity", () => {
    const firstReset = jest.fn()
    const secondReset = jest.fn()
    const { rerender } = renderHook(
      ({ reset }) => useSuccessReset({ isSuccess: true, reset }),
      { initialProps: { reset: firstReset } }
    )

    jest.advanceTimersByTime(2000)
    rerender({ reset: secondReset })
    jest.advanceTimersByTime(1000)

    expect(firstReset).not.toHaveBeenCalled()
    expect(secondReset).toHaveBeenCalledTimes(1)
  })
})
