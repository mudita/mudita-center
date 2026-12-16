/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { useState } from "react"
import styled from "styled-components"
import type { Meta, StoryObj } from "@storybook/react"
import { action } from "storybook/actions"
import { storybookHelper } from "app-theme/utils"
import { ActionButtonState, ButtonSize, ButtonType } from "app-theme/models"
import { ActionButton, ActionButtonProps } from "./action-button"
import { useSuccessReset } from "./use-success-reset"

const Decorator = styled.div`
  align-self: center;
  justify-self: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2.4rem;
`

// Existing Harmony copy is used only to show the states.
const messages: ActionButtonProps["messages"] = {
  [ActionButtonState.Idle]: "harmony.overview.time.synchronizeButton",
  [ActionButtonState.Pending]: "harmony.overview.time.synchronizingButton",
  [ActionButtonState.Success]: "harmony.overview.time.synchronizedButton",
}

const meta: Meta<typeof ActionButton> = {
  title: "UI/ActionButton",
  component: ActionButton,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "The `<ActionButton>` component is a button for an action with a visible result, " +
          "such as saving a setting on a device.\n\n" +
          "- **idle**: the button in the given `type`, without an icon,\n" +
          "- **pending**: always primary, with a spinning icon, disabled,\n" +
          "- **success**: the given `type`, with a check icon.\n\n" +
          "`ActionButton.getState({ isPending, isSuccess })` maps a mutation to a state. " +
          "The `useSuccessReset({ isSuccess, reset })` hook returns from success to idle after 3 seconds.\n\n" +
          "An error state is not part of the component yet.",
      },
    },
  },
  decorators: [
    (Story) => (
      <Decorator>
        <Story />
      </Decorator>
    ),
  ],
}

export default meta

type Story = StoryObj<typeof ActionButton>

export const Default: Story = {
  name: "Default",
  args: {
    state: ActionButtonState.Idle,
    messages,
    type: ButtonType.Primary,
    size: ButtonSize.Medium,
    disabled: false,
    onClick: action("onClick"),
  },
  argTypes: {
    state: storybookHelper
      .assignCategory("Functional")
      .addDescription("Current state of the action.")
      .apply({
        control: "radio",
        options: Object.values(ActionButtonState),
      }),
    messages: storybookHelper
      .assignCategory("Functional")
      .addDescription("Message ids for each state.")
      .apply(),
    onClick: storybookHelper
      .assignCategory("Functional")
      .addDescription("Starts the action.")
      .apply(),
    type: storybookHelper
      .assignCategory("Styles")
      .addDescription(
        "Button type in the idle and success states. The pending state is always primary."
      )
      .apply({
        control: "radio",
        options: [ButtonType.Primary, ButtonType.Secondary],
      }),
    size: storybookHelper
      .assignCategory("Styles")
      .addDescription("Button size.")
      .apply({ control: "select", options: Object.values(ButtonSize) }),
    disabled: storybookHelper
      .assignCategory("Functional")
      .addDescription(
        "Disables the button in the idle and success states, e.g. until a value changes."
      )
      .apply({ control: "boolean" }),
    className: storybookHelper.disableControl().apply(),
    "data-testid": storybookHelper.disableControl().apply(),
  },
}

export const Pending: Story = {
  name: "Pending",
  args: { ...Default.args, state: ActionButtonState.Pending },
  argTypes: Default.argTypes,
}

export const Success: Story = {
  name: "Success",
  args: { ...Default.args, state: ActionButtonState.Success },
  argTypes: Default.argTypes,
}

export const Disabled: Story = {
  name: "Disabled",
  args: { ...Default.args, disabled: true },
  argTypes: Default.argTypes,
}

export const Secondary: Story = {
  name: "Secondary (Harmony time synchronization)",
  args: { ...Default.args, type: ButtonType.Secondary },
  argTypes: Default.argTypes,
}

const InteractiveActionButton = (
  props: Pick<ActionButtonProps, "type" | "size">
) => {
  const [isPending, setIsPending] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)

  useSuccessReset({ isSuccess, reset: () => setIsSuccess(false) })

  const handleClick = () => {
    action("onClick")()
    setIsSuccess(false)
    setIsPending(true)
    setTimeout(() => {
      setIsPending(false)
      setIsSuccess(true)
    }, 1000)
  }

  return (
    <ActionButton
      {...props}
      state={ActionButton.getState({ isPending, isSuccess })}
      messages={messages}
      onClick={handleClick}
    />
  )
}

export const Interactive: Story = {
  name: "Full cycle",
  render: () => (
    <InteractiveActionButton
      type={ButtonType.Primary}
      size={ButtonSize.Medium}
    />
  ),
  parameters: {
    docs: {
      description: {
        story:
          "Click to run a simulated action: pending for 1 second, then success for 3 seconds " +
          "(`useSuccessReset`), then idle again.",
      },
      source: {
        code: `const { mutate, isPending, isSuccess, reset } = useSaveMutation()
useSuccessReset({ isSuccess, reset })

<ActionButton
  state={ActionButton.getState({ isPending, isSuccess })}
  messages={messages}
  onClick={() => mutate()}
/>`,
      },
    },
  },
}
