/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { DeviceStatus } from "devices/common/models"
import { useQueryClient } from "@tanstack/react-query"
import { ApiDevice, ApiDeviceErrorType } from "devices/api-device/models"
import {
  useDeviceConfigQuery,
  useDeviceMenuQuery,
  useDeviceStatusQuery,
} from "../hooks"
import { useCallback, useEffect, useRef } from "react"
import { delay, platform } from "app-utils/common"
import { useDeviceFreezer } from "app-serialport/renderer"
import { performSystemAction, useOutboxQuery } from "devices/api-device/feature"

const DEFAULT_CHUNK_SIZE_IN_BYTES = 14_336
const DEFAULT_OUTBOX_EVENTS_COUNTER = 100

export const useApiDeviceInitializer = (device: ApiDevice) => {
  const queryClient = useQueryClient()
  const freezeTimeoutRef = useRef<NodeJS.Timeout>(undefined)
  const { freeze, unfreeze } = useDeviceFreezer()

  const { isLoading: isConfigLoading, isError: isConfigError } =
    useDeviceConfigQuery(device)
  const {
    isLoading: isMenuLoading,
    isError: isMenuError,
    failureReason: menuFailureReason,
    failureCount: menuFailureCount,
  } = useDeviceMenuQuery<ApiDeviceErrorType>(device)
  const { data: status } = useDeviceStatusQuery(device)
  useOutboxQuery(device, status === DeviceStatus.Initialized)

  const setStatus = useCallback(
    (status: DeviceStatus) => {
      queryClient.setQueryData(useDeviceStatusQuery.queryKey(device.id), status)
    },
    [device.id, queryClient]
  )

  const determineStatus = useCallback(async () => {
    if (isConfigLoading || (isMenuLoading && menuFailureCount < 3)) {
      setStatus(DeviceStatus.Initializing)
      return
    }
    await delay(500)
    if (
      isConfigError ||
      (isMenuError && menuFailureReason !== ApiDeviceErrorType.DeviceLocked)
    ) {
      setStatus(DeviceStatus.CriticalError)
      return
    }
    if (menuFailureReason === ApiDeviceErrorType.DeviceLocked) {
      setStatus(DeviceStatus.Locked)
      return
    }
    setStatus(DeviceStatus.Initialized)
  }, [
    isConfigError,
    isConfigLoading,
    isMenuError,
    isMenuLoading,
    menuFailureCount,
    menuFailureReason,
    setStatus,
  ])

  useEffect(() => {
    void performSystemAction(device, {
      action: "serial-port-setup",
      // TODO: Increase chunk size factor when properly tested
      chunkSizeInBytes: DEFAULT_CHUNK_SIZE_IN_BYTES * 1,
      outboxEventsCounter: DEFAULT_OUTBOX_EVENTS_COUNTER * 5,
    })
  }, [device])

  useEffect(() => {
    void determineStatus()
  }, [determineStatus])

  // Arm the freeze as soon as the menu query reports the device as locked,
  // rather than waiting for the status to settle on `Locked`. A locked device
  // re-enumerates the moment the user unlocks it, while `determineStatus` needs
  // ~1.5s to get there (menu retries plus the deliberate UI debounce). If the
  // port closes first, `handleClose` disconnects instead of freezing and the
  // device is destroyed mid-re-enumeration, which surfaces as a critical error.
  // Note that arming is not inert: while a device is freezable, a failed
  // request makes `SerialPortDevice.request` freeze it and retry instead of
  // returning the error. That already applied from the moment the status
  // settled on `Locked`; arming earlier only brings it forward by ~1.5s.
  useEffect(() => {
    if (
      menuFailureReason === ApiDeviceErrorType.DeviceLocked ||
      status === DeviceStatus.Locked
    ) {
      freeze(device, platform === "windows" ? 20_000 : 5_000)
    }
    if (status === DeviceStatus.Initialized) {
      clearTimeout(freezeTimeoutRef.current)
      freezeTimeoutRef.current = setTimeout(() => {
        unfreeze(device)
      }, 1_000)
    }
  }, [device, freeze, menuFailureReason, status, unfreeze])
}
