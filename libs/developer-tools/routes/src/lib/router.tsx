/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { useLayoutEffect } from "react"
import { Navigate, Route } from "react-router"
import { useDispatch } from "react-redux"
import { registerMenuGroups, useMenuItemsRegister } from "app-routing/feature"
import { MenuIndex } from "app-routing/models"
import { IconType } from "app-theme/models"
import { isDeveloperToolsEnabled } from "developer-tools/feature"
import { developerToolsPaths } from "./paths"
import { InstallFirmwarePage } from "./install-firmware/install-firmware.page"
import { FlashImagePage } from "./flash-image/flash-image.page"

// Developer tools are for development and QA only, so their texts are not translated.
export const useDeveloperToolsRouter = () => {
  const dispatch = useDispatch()
  const enabled = isDeveloperToolsEnabled()

  useLayoutEffect(() => {
    if (enabled) {
      dispatch(
        registerMenuGroups([
          {
            index: MenuIndex.DeveloperTools,
            title: "Developer tools",
            badge: "Dev",
          },
        ])
      )
    }
  }, [dispatch, enabled])

  useMenuItemsRegister(
    MenuIndex.DeveloperTools,
    enabled
      ? [
          {
            index: 0,
            title: "Install firmware",
            icon: IconType.Download,
            path: developerToolsPaths.installFirmware,
          },
          {
            index: 1,
            title: "Flash image",
            icon: IconType.RecoveryMode,
            path: developerToolsPaths.flashImage,
          },
        ]
      : []
  )

  if (!enabled) {
    return null
  }

  return (
    <Route>
      <Route
        path={developerToolsPaths.index}
        element={<Navigate to={developerToolsPaths.installFirmware} />}
      />
      <Route
        path={developerToolsPaths.installFirmware}
        element={<InstallFirmwarePage />}
      />
      <Route
        path={developerToolsPaths.flashImage}
        element={<FlashImagePage />}
      />
    </Route>
  )
}
