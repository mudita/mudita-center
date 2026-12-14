/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { SelectPlacement } from "app-theme/models"

/** Height of one option, in rem. */
export const SELECT_OPTION_HEIGHT = 4
/** Maximum height of the list, in rem. Longer lists scroll. */
export const SELECT_LIST_MAX_HEIGHT = 22
/** Vertical padding of the list plus the gap between the field and the list, in rem. */
export const SELECT_LIST_SPACING = 1.2

interface ResolvePlacementParams {
  placement: SelectPlacement
  spaceAbove: number
  spaceBelow: number
  listHeight: number
}

/**
 * Decides on which side of the field the list opens. With "auto" the list
 * opens downwards when it fits there, otherwise on the side with more space.
 */
export const resolveSelectPlacement = ({
  placement,
  spaceAbove,
  spaceBelow,
  listHeight,
}: ResolvePlacementParams): Exclude<SelectPlacement, "auto"> => {
  if (placement !== "auto") {
    return placement
  }
  if (spaceBelow >= listHeight || spaceBelow >= spaceAbove) {
    return "bottom"
  }
  return "top"
}

/**
 * Expected height of the list in rem, used to choose the placement before
 * the list is rendered.
 */
export const getSelectListHeight = (itemsCount: number) => {
  return (
    Math.min(itemsCount * SELECT_OPTION_HEIGHT, SELECT_LIST_MAX_HEIGHT) +
    SELECT_LIST_SPACING
  )
}

/**
 * Index of the option highlighted after a navigation key, or `undefined`
 * when the key does not move the highlight.
 */
export const getNextHighlightedIndex = (
  key: string,
  currentIndex: number,
  itemsCount: number
): number | undefined => {
  if (itemsCount === 0) {
    return undefined
  }
  const lastIndex = itemsCount - 1
  switch (key) {
    case "ArrowDown":
      return currentIndex < 0 ? 0 : Math.min(currentIndex + 1, lastIndex)
    case "ArrowUp":
      return currentIndex < 0 ? lastIndex : Math.max(currentIndex - 1, 0)
    case "Home":
    case "PageUp":
      return 0
    case "End":
    case "PageDown":
      return lastIndex
    default:
      return undefined
  }
}
