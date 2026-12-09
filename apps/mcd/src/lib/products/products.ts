/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { inspectDeviceNImage } from "./device-n-image"
import { inspectMuditaOsPackage } from "./muditaos-package"
import { ProductDefinition } from "./product"

/** Products with known package formats; other products are published as given. */
export const PRODUCTS: Record<string, ProductDefinition> = {
  MuditaDeviceN: { platform: "nucleo", inspectImage: inspectDeviceNImage },
  BellHybrid: { platform: "rt1051", inspectImage: inspectMuditaOsPackage },
  PurePhone: { platform: "rt1051", inspectImage: inspectMuditaOsPackage },
}

export const getProductDefinition = (
  product: string
): ProductDefinition | undefined => PRODUCTS[product]
