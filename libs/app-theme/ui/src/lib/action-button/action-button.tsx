/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { FunctionComponent } from "react"
import {
  ActionButtonState,
  ButtonSize,
  ButtonType,
  IconType,
} from "app-theme/models"
import { Messages } from "app-localize/utils"
import { Button } from "../button/button"

export interface ActionButtonProps {
  state: ActionButtonState
  /** Message ids for each state, e.g. "Apply", "Applying…", "Applied". */
  messages: Record<ActionButtonState, Messages["id"]>
  onClick: VoidFunction
  /** Button type in the idle and success states. The pending state is always primary. */
  type?: Exclude<ButtonType, ButtonType.Text>
  size?: ButtonSize
  /** Disables the button in the idle and success states, e.g. until a value changes. */
  disabled?: boolean
  className?: string
  "data-testid"?: string
}

const getActionButtonState = ({
  isPending,
  isSuccess,
}: {
  isPending: boolean
  isSuccess: boolean
}) => {
  if (isPending) {
    return ActionButtonState.Pending
  }
  if (isSuccess) {
    return ActionButtonState.Success
  }
  return ActionButtonState.Idle
}

const icons: Record<ActionButtonState, IconType | undefined> = {
  [ActionButtonState.Idle]: undefined,
  [ActionButtonState.Pending]: IconType.Refreshing,
  [ActionButtonState.Success]: IconType.CheckCircle,
}

/**
 * A button for an action with a visible result: idle, pending (spinning
 * icon, disabled) and success (check icon). Pair it with `useSuccessReset`
 * to return from success to idle after a while.
 */
export const ActionButton: FunctionComponent<ActionButtonProps> & {
  getState: typeof getActionButtonState
} = ({
  state,
  messages,
  onClick,
  type = ButtonType.Primary,
  size,
  disabled,
  className,
  "data-testid": dataTestId,
}) => {
  const pending = state === ActionButtonState.Pending

  return (
    <Button
      type={pending ? ButtonType.Primary : type}
      size={size}
      icon={icons[state]}
      disabled={pending || disabled}
      message={messages[state]}
      onClick={() => onClick()}
      className={className}
      data-testid={dataTestId}
    />
  )
}

ActionButton.getState = getActionButtonState
