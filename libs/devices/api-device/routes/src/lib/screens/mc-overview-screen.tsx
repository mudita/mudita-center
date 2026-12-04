/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { FunctionComponent, useCallback, useMemo } from "react"
import { ApiDevice } from "devices/api-device/models"
import { Overview } from "devices/common/ui"
import { DeviceImageColor, DeviceImageType } from "devices/common/models"
import { Icon, Typography } from "app-theme/ui"
import { useApiFeatureQuery } from "devices/api-device/feature"
import { IconSize, IconType } from "app-theme/models"
import { motion } from "motion/react"
import {
  useActiveDeviceQuery,
  useDeviceConfigQuery,
} from "devices/common/feature"
import styled from "styled-components"
import { DashboardHeaderTitle } from "app-routing/feature"
import { McOverviewStatus, McOverviewUpdate } from "devices/api-device/ui"
import { SerialPortDeviceSubtype } from "app-serialport/models"
import { useParams } from "react-router"
import { BackupSection } from "../components/backup-section/backup-section"
import { ApiDeviceOsUpdateSection } from "../components/os-update-section/api-device-os-update-section"
import { useHelpShortcut } from "help/feature"
import { defineMessages, formatMessage } from "app-localize/utils"
import { Product } from "app-utils/models"

const messages = defineMessages({
  loadError: {
    id: "apiDevice.overview.loadError",
  },
  deviceNName: {
    id: "general.devices.deviceN.name",
  },
  deviceNOsName: {
    id: "general.devices.deviceN.osName",
  },
})

export const McOverviewScreen: FunctionComponent = () => {
  const { subviewKey } = useParams()
  const helpShortcut = useHelpShortcut()
  const { data: device } = useActiveDeviceQuery<ApiDevice>()
  const { data: feature, isError } = useApiFeatureQuery("mc-overview", device)
  const { data: config } = useDeviceConfigQuery(device)
  const isDeviceN = device?.deviceSubtype === SerialPortDeviceSubtype.DeviceN
  // TODO: devices should declare "mc-os-update" in features; until the Device N firmware
  // does, the section is always shown for Device N.
  const supportsOsUpdate =
    isDeviceN ||
    Boolean(
      config && "features" in config && config.features.includes("mc-os-update")
    )

  const deviceImageType = useMemo(() => {
    if (isDeviceN) {
      return DeviceImageType.DeviceN
    }
    return DeviceImageType.Kompakt
  }, [isDeviceN])

  const onHelpButtonClick = useCallback(() => {
    helpShortcut("how-to-update-kompakt")
  }, [helpShortcut])

  const sections = useMemo(() => {
    const status = feature?.status && {
      title: feature.status.title,
      badgeText: feature.status.badgeText,
      children: <McOverviewStatus fields={feature.status.fields} />,
    }
    const osName = formatMessage(messages.deviceNOsName)
    const osUpdate =
      supportsOsUpdate && device
        ? {
            title: osName,
            children: (
              <ApiDeviceOsUpdateSection
                device={device}
                product={Product.DeviceN}
                deviceName={formatMessage(messages.deviceNName)}
                osName={osName}
                helpShortcutKey={"device-n-os-update-fail"}
              />
            ),
          }
        : undefined
    const update = !osUpdate &&
      feature?.update && {
        title: feature.update.title,
        badgeText: feature.update.badgeText,
        children: (
          <McOverviewUpdate
            version={feature.update.version}
            // TODO(CP-4076): The help article covers Kompakt only - add a Device N article when available.
            onHelpButtonClick={isDeviceN ? undefined : onHelpButtonClick}
          />
        ),
      }
    const backup = feature?.backup && {
      title: feature.backup.title,
      children: (
        <BackupSection
          backupFeatures={feature.backup.backupFeatures}
          restoreFeatures={feature.backup.restoreFeatures}
        />
      ),
    }
    return [status, osUpdate ?? update, backup].filter((section) => !!section)
  }, [device, feature, isDeviceN, onHelpButtonClick, supportsOsUpdate])

  if (!feature && isError) {
    return (
      <LoaderWrapper
        key="error"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
      >
        <Typography.P1 data-testid="overview-load-error">
          {formatMessage(messages.loadError)}
        </Typography.P1>
      </LoaderWrapper>
    )
  }

  if (!feature) {
    return (
      <LoaderWrapper
        key="loader"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
      >
        <Icon type={IconType.Spinner} size={IconSize.Large} />
      </LoaderWrapper>
    )
  }

  return (
    <>
      <DashboardHeaderTitle title={feature.title} back={!!subviewKey} />
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
      >
        <Overview
          deviceImageType={deviceImageType}
          deviceImageColor={feature.summary.imgVariant as DeviceImageColor}
          serialNumberLabel={feature.summary.serialNumber?.label}
          serialNumber={feature.summary.serialNumber?.value}
          deviceTypeLabel={feature.summary.deviceVersion?.label}
          deviceType={feature.summary.deviceVersion?.value}
          detailsSections={sections}
          aboutSection={
            feature.summary.about?.button
              ? {
                  icon: feature.summary.about.button.icon,
                  buttonText: feature.summary.about.button.text,
                }
              : undefined
          }
        />
      </motion.div>
    </>
  )
}

const LoaderWrapper = styled(motion.div)`
  display: flex;
  width: 100%;
  height: 100%;
  justify-content: center;
  align-items: center;
`
