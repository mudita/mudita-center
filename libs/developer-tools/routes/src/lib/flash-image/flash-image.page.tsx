/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { FunctionComponent, useEffect } from "react"
import styled from "styled-components"
import { useDispatch } from "react-redux"
import { DashboardHeaderTitle } from "app-routing/feature"
import { LegacyProduct } from "app-utils/models"
import {
  setDevicesDrawerVisibility,
  useActiveDeviceQuery,
  useDeviceConfigQuery,
  useDevicesQuery,
} from "devices/common/feature"
import { Harmony } from "devices/harmony/models"
import { HarmonySerialPort } from "devices/harmony/adapters"
import { HarmonyMscSerialPort } from "devices/harmony-msc/adapters"
import { isBelowMinVersion } from "developer-tools/feature"
import { Card } from "../install-firmware/card"
import { DeviceBar } from "../install-firmware/device-bar"
import { DeveloperTokenField } from "../install-firmware/developer-token-field"
import { FirmwareVersions } from "../install-firmware/firmware-versions"
import { FlashFromFile } from "./flash-from-file"
import { FlashStepsModal } from "./flash-steps-modal"
import { useFlashImageFlow } from "./use-flash-image-flow"

// Harmony is published as BellHybrid in the release bucket.
const product = LegacyProduct.BellHybrid

// The bootloader is part of the firmware from 1.9.0; older devices need it swapped by hand.
const MIN_VERSION = "1.9.0"

export const FlashImagePage: FunctionComponent = () => {
  const dispatch = useDispatch()
  const { data: device } = useActiveDeviceQuery()
  const { data: devices = [] } = useDevicesQuery()
  const isHarmony = !!device && HarmonySerialPort.isCompatible(device)
  const isHarmonyMsc = !!device && HarmonyMscSerialPort.isCompatible(device)
  const { data: config } = useDeviceConfigQuery<Harmony>(
    isHarmony ? (device as Harmony) : undefined
  )
  const flow = useFlashImageFlow()
  const running = flow.state.status === "running"

  // The Harmony disconnects and connects again in another mode; Center shows the devices
  // drawer on that, which only gets in the way here.
  useEffect(() => {
    if (running) {
      dispatch(setDevicesDrawerVisibility(false))
    }
  }, [device?.id, devices.length, dispatch, running])

  const oldBootloader =
    isHarmony && !!config && isBelowMinVersion(config.version, MIN_VERSION)

  const content = (() => {
    if (running) {
      return null
    }
    if (devices.length > 1) {
      return (
        <Card>
          Disconnect the other devices: an image is flashed through mass storage
          with only the Harmony connected.
        </Card>
      )
    }
    if (!device || !(isHarmony || isHarmonyMsc)) {
      return <Card>Connect a Mudita Harmony to flash an image on it.</Card>
    }
    return (
      <>
        <DeviceBar
          name={
            isHarmonyMsc ? "Mudita Harmony (mass storage)" : "Mudita Harmony"
          }
          product={product}
          osVersion={config?.version}
          serialNumber={config?.serialNumber}
        />
        {oldBootloader && (
          <Card>
            The OS is {config?.version}, so the bootloader is older than{" "}
            {MIN_VERSION}: it has to be swapped by hand before flashing.
          </Card>
        )}
        <Card>
          <FirmwareVersions
            mode="flash"
            product={product}
            installedVersion={config?.version}
            minVersion={MIN_VERSION}
            disabled={oldBootloader}
            toolbarAction={
              <FlashFromFile
                minVersion={MIN_VERSION}
                disabled={oldBootloader}
                onPick={(path, name) => flow.request({ path }, name)}
              />
            }
            onInstall={(release) => {
              if (release.image) {
                flow.request(
                  {
                    url: release.image.url,
                    name: release.image.file,
                    size: release.image.size,
                  },
                  release.version
                )
              }
            }}
          />
        </Card>
      </>
    )
  })()

  return (
    <>
      <DashboardHeaderTitle title="Flash image" />
      <Wrapper>
        <Subtitle>
          Writes a whole image through mass storage (MSC); all data on the
          device is erased.
        </Subtitle>
        <DeveloperTokenField />
        {content}
        <Hint>
          Writing the image asks for the administrator password of the computer
          (macOS, Linux) or a UAC confirmation (Windows). After flashing, finish
          the onboarding on the Harmony.
        </Hint>
      </Wrapper>
      <FlashStepsModal
        state={flow.state}
        onConfirm={() => void flow.run()}
        onClose={flow.close}
      />
    </>
  )
}

const Wrapper = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2rem;
  padding: ${({ theme }) => `${theme.app.space.xl} ${theme.app.space.xxl}`};
  overflow: auto;
`

const Subtitle = styled.p`
  margin: 0;
  font-size: 1.4rem;
  color: ${({ theme }) => theme.app.color.grey1};
`

const Hint = styled.p`
  margin: 0;
  font-size: 1.2rem;
  color: ${({ theme }) => theme.app.color.grey2};
`
