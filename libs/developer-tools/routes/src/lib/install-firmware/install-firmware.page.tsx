/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { FunctionComponent } from "react"
import styled from "styled-components"
import { DashboardHeaderTitle } from "app-routing/feature"
import { SerialPortDeviceSubtype } from "app-serialport/models"
import { useActiveDeviceQuery } from "devices/common/feature"
import { HarmonySerialPort } from "devices/harmony/adapters"
import { HarmonyMscSerialPort } from "devices/harmony-msc/adapters"
import { ApiDeviceSerialPort } from "devices/api-device/adapters"
import { HarmonyFirmwareInstaller } from "./harmony-firmware-installer"
import { DeviceNFirmwareInstaller } from "./device-n-firmware-installer"
import { Card } from "./card"
import { DeveloperTokenField } from "./developer-token-field"

export const InstallFirmwarePage: FunctionComponent = () => {
  const { data: device } = useActiveDeviceQuery()

  const content = (() => {
    if (!device) {
      return <Card>Connect a device to install firmware on it.</Card>
    }
    if (HarmonyMscSerialPort.isCompatible(device)) {
      return (
        <Card>
          The Harmony is in MSC mode: flash an image on the Flash image page.
        </Card>
      )
    }
    if (HarmonySerialPort.isCompatible(device)) {
      return <HarmonyFirmwareInstaller device={device} />
    }
    if (
      ApiDeviceSerialPort.isCompatible(device) &&
      device.deviceSubtype === SerialPortDeviceSubtype.DeviceN
    ) {
      return <DeviceNFirmwareInstaller device={device} />
    }
    return <Card>Installing firmware is not supported for this device.</Card>
  })()

  return (
    <>
      <DashboardHeaderTitle title="Install firmware" />
      <Wrapper>
        <DeveloperTokenField />
        {content}
        <Hint>
          Versions are published with mcd and listed by the release server for
          holders of a developer token. Installing uses the same steps and
          dialogs as the update in Overview; older versions are installed as a
          downgrade.
        </Hint>
      </Wrapper>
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

const Hint = styled.p`
  margin: 0;
  font-size: 1.2rem;
  color: ${({ theme }) => theme.app.color.grey2};
`
