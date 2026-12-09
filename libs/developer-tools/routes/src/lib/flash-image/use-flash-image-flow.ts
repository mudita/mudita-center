/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { useCallback, useEffect, useRef, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { delay } from "app-utils/common"
import { AppSerialPort } from "app-serialport/renderer"
import { SerialPortDeviceType } from "app-serialport/models"
import { getActiveDevice } from "devices/common/feature"
import { HarmonySerialPort } from "devices/harmony/adapters"
import { rebootHarmonyToMsc } from "devices/harmony/feature"
import {
  HarmonyMsc,
  HarmonyMscProcessErrorName,
  HarmonyMscProcessState,
} from "devices/harmony-msc/models"
import {
  DeveloperFlashImage,
  flashHarmonyMsc,
  setDeveloperFlashImage,
} from "devices/harmony-msc/feature"

export enum FlashStep {
  SwitchToMsc,
  PrepareImage,
  WriteImage,
  Restart,
}

export type FlashFlowState =
  | { status: "idle" }
  | { status: "confirm"; label: string }
  | {
      status: "running"
      label: string
      step: FlashStep
      progress?: number
      action?: "manual-msc" | "terminal" | "back-button"
    }
  | { status: "done"; label: string }
  | { status: "failed"; label: string; error: string }

// Picked in the table (downloaded) or from disk.
export type FlashImageSource = DeveloperFlashImage

const MSC_TIMEOUT_MS = 90_000
// Switching to mass storage by hand takes longer.
const MANUAL_MSC_TIMEOUT_MS = 5 * 60_000
const POLL_INTERVAL_MS = 500

const stepOfState: Partial<Record<HarmonyMscProcessState, FlashStep>> = {
  [HarmonyMscProcessState.GettingFilesDetails]: FlashStep.PrepareImage,
  [HarmonyMscProcessState.DownloadingFiles]: FlashStep.PrepareImage,
  [HarmonyMscProcessState.UnpackingFiles]: FlashStep.PrepareImage,
  [HarmonyMscProcessState.FlashingProcess]: FlashStep.WriteImage,
  [HarmonyMscProcessState.SetupTerminal]: FlashStep.WriteImage,
  [HarmonyMscProcessState.FinalStep]: FlashStep.Restart,
  [HarmonyMscProcessState.Restarting]: FlashStep.Restart,
}

class FlashFlowError extends Error {}

// The Harmony reconnects as a mass storage device after the restart; with a single device
// connected Center makes it the active one.
const waitForMscDevice = async (signal: AbortSignal, timeout: number) => {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    if (signal.aborted) {
      return undefined
    }
    const devices = await AppSerialPort.getCurrentDevices()
    const msc = devices.find(
      (device) => device.deviceType === SerialPortDeviceType.HarmonyMsc
    )
    if (msc) {
      return msc as unknown as HarmonyMsc
    }
    await delay(POLL_INTERVAL_MS)
  }
  throw new FlashFlowError("The Harmony did not restart in mass storage mode")
}

/**
 * Flashes a Harmony image: restarts the Harmony in mass storage (MSC) mode, unless it already
 * is in it, and runs the MSC flashing flow of the recovery mode with the picked image.
 * The state lives in the page, so it survives the device switching modes.
 */
export const useFlashImageFlow = () => {
  const queryClient = useQueryClient()
  const [state, setState] = useState<FlashFlowState>({ status: "idle" })
  const imageRef = useRef<FlashImageSource>(undefined)
  const controllerRef = useRef<AbortController>(undefined)
  const mscDeviceRef = useRef<HarmonyMsc>(undefined)
  // Settles when the last run has left flashHarmonyMsc and cleared the developer image.
  const settledRef = useRef<Promise<void>>(Promise.resolve())

  useEffect(() => () => controllerRef.current?.abort(), [])

  const request = useCallback((image: FlashImageSource, label: string) => {
    imageRef.current = image
    setState({ status: "confirm", label })
  }, [])

  const run = useCallback(async () => {
    const image = imageRef.current
    if (state.status !== "confirm" || !image) {
      return
    }
    const { label } = state
    const controller = new AbortController()
    controllerRef.current = controller
    const { signal } = controller
    setState({ status: "running", label, step: FlashStep.SwitchToMsc })
    // A cancelled run aborts asynchronously; the next one starts once it has cleaned up, so
    // its cleanup never clears the image of the next run.
    const previous = settledRef.current
    let settle = () => undefined as void
    settledRef.current = new Promise<void>((resolve) => {
      settle = resolve
    })

    try {
      await previous
      if (signal.aborted) {
        return
      }
      let timeout = MSC_TIMEOUT_MS
      const active = getActiveDevice(queryClient)
      if (active && HarmonySerialPort.isCompatible(active)) {
        const rebooted = await rebootHarmonyToMsc(active)
        if (!rebooted.ok) {
          // Older versions (e.g. 1.9.0) cannot restart in mass storage mode through the API.
          setState({
            status: "running",
            label,
            step: FlashStep.SwitchToMsc,
            action: "manual-msc",
          })
          timeout = MANUAL_MSC_TIMEOUT_MS
        }
      }
      const msc = await waitForMscDevice(signal, timeout)
      if (!msc) {
        return
      }
      mscDeviceRef.current = msc

      setDeveloperFlashImage(image)
      const result = await flashHarmonyMsc({
        device: msc,
        signal,
        onProgress: ({ state: processState, progress }) => {
          const step = stepOfState[processState]
          if (step === undefined || signal.aborted) {
            return
          }
          setState({
            status: "running",
            label,
            step,
            progress,
            action:
              processState === HarmonyMscProcessState.SetupTerminal
                ? "terminal"
                : processState === HarmonyMscProcessState.FinalStep
                  ? "back-button"
                  : undefined,
          })
        },
      })
      AppSerialPort.reset()

      if (signal.aborted) {
        return
      }
      if (result.ok) {
        setState({ status: "done", label })
      } else if (result.error.name !== HarmonyMscProcessErrorName.Aborted) {
        throw new FlashFlowError("The image could not be flashed")
      }
    } catch (error) {
      if (!signal.aborted) {
        setState({
          status: "failed",
          label,
          error:
            error instanceof FlashFlowError
              ? error.message
              : "The image could not be flashed",
        })
      }
    } finally {
      setDeveloperFlashImage(undefined)
      settle()
    }
  }, [queryClient, state])

  const close = useCallback(() => {
    controllerRef.current?.abort()
    controllerRef.current = undefined
    if (mscDeviceRef.current) {
      AppSerialPort.unfreeze(mscDeviceRef.current.id)
      mscDeviceRef.current = undefined
    }
    imageRef.current = undefined
    setDeveloperFlashImage(undefined)
    setState({ status: "idle" })
  }, [])

  return { state, request, run, close }
}
