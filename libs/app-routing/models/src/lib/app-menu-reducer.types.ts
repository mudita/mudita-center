/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { IconType } from "app-theme/models"

export enum MenuIndex {
  Basic,
  Device,
  App,
  DeveloperTools,
}

export interface MenuItem {
  title: string
  icon: IconType
  items?: Omit<MenuItem, "icon" | "items">[]
  index?: number
  path: string
}

export interface MenuGroup {
  index: MenuIndex
  title?: string
  // A short label shown next to the title, e.g. for groups available in development builds only.
  badge?: string
  items?: MenuItem[]
}

export interface AppMenuReducer {
  groups: MenuGroup[]
}
