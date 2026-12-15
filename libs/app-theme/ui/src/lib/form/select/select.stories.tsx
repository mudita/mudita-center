/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { useState } from "react"
import styled from "styled-components"
import type { Meta, StoryObj } from "@storybook/react"
import { action } from "storybook/actions"
import { storybookHelper } from "app-theme/utils"
import { Select, SelectProps } from "./select"

const minutes = [5, 10, 15, 20, 30]
const formatMinutes = (value: number) => `${value} minutes`

const Decorator = styled.div`
  display: flex;
  flex-direction: column;
  align-self: center;
  justify-self: center;
  width: 18.4rem;
  gap: 2.4rem;
`

const ControlledSelect = ({
  value: initialValue,
  onChange,
  ...props
}: SelectProps<number>) => {
  const [value, setValue] = useState(initialValue)
  return (
    <Select
      {...props}
      value={value}
      onChange={(item) => {
        setValue(item)
        onChange(item)
      }}
    />
  )
}

const meta: Meta<SelectProps<number>> = {
  title: "UI/Select",
  component: Select,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "The `<Select>` component lets users pick one option from a list.\n\n" +
          "Options come from the data source and are displayed with `formatItem`. " +
          "The selected option is marked with a check icon.\n\n" +
          "The opened list covers the field. It opens downwards (attached to the top of the field) " +
          "or upwards (attached to the bottom of the field), see `placement`. With `auto`, it opens downwards " +
          "when it fits there, otherwise on the side with more space.\n\n" +
          "Keyboard: Enter, Space and arrow keys open the list; arrows, Home and End move the highlight; " +
          "Enter or Space selects; Escape closes without a change.",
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
  render: (args) => <ControlledSelect {...args} />,
}

export default meta

type Story = StoryObj<SelectProps<number>>

export const Default: Story = {
  name: "Default",
  args: {
    items: minutes,
    value: 10,
    formatItem: formatMinutes,
    alignLeadingNumbers: true,
    placement: "auto",
    disabled: false,
    onChange: action("onChange"),
  },
  argTypes: {
    items: storybookHelper
      .assignCategory("Functional")
      .addDescription("Options to choose from, provided by the data source.")
      .apply(),
    value: storybookHelper
      .assignCategory("Functional")
      .addDescription("Currently selected option.")
      .apply({ control: "select", options: minutes }),
    onChange: storybookHelper
      .assignCategory("Functional")
      .addDescription(
        "Called with the chosen option. It is not called when the selected option is chosen again."
      )
      .apply(),
    formatItem: storybookHelper
      .assignCategory("Functional")
      .addDescription("Text displayed for an option.")
      .apply(),
    alignLeadingNumbers: storybookHelper
      .assignCategory("Styles")
      .addDescription(
        "Puts a leading number in a right-aligned column, so the rest of the labels line up."
      )
      .apply({ control: "boolean" }),
    getItemKey: storybookHelper
      .assignCategory("Functional")
      .addDescription("Unique key of an option. Defaults to `String(item)`.")
      .apply(),
    placement: storybookHelper
      .assignCategory("Functional")
      .addDescription("Side on which the list opens.")
      .apply({ control: "radio", options: ["auto", "bottom", "top"] }),
    disabled: storybookHelper
      .assignCategory("Functional")
      .addDescription("Disables interaction with the field.")
      .apply({ control: "boolean" }),
    placeholder: storybookHelper
      .assignCategory("Functional")
      .addDescription("Text displayed when no option is selected.")
      .apply({ control: "text" }),
    className: storybookHelper.disableControl().apply(),
    "aria-label": storybookHelper.disableControl().apply(),
    "data-testid": storybookHelper.disableControl().apply(),
  },
  parameters: {
    docs: {
      source: {
        code: `<Select
  items={durations}
  value={duration}
  formatItem={(value) => intl.formatMessage(messages.minutes, { value })}
  onChange={setDuration}
/>`,
      },
    },
  },
}

const BottomOfScreen = styled.div`
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  height: 40rem;
`

export const OpensUpwards: Story = {
  name: "Opens upwards near the bottom edge",
  args: Default.args,
  argTypes: Default.argTypes,
  decorators: [
    (Story) => (
      <BottomOfScreen>
        <Story />
      </BottomOfScreen>
    ),
  ],
  parameters: {
    layout: "fullscreen",
    docs: {
      description: {
        story:
          'With `placement="auto"` the list opens above the field when there is not enough space below. ' +
          "Open the story in the canvas view to see it at the bottom of the screen.",
      },
    },
  },
}

export const ForcedTop: Story = {
  name: "Placement: top",
  args: { ...Default.args, placement: "top" },
  argTypes: Default.argTypes,
  decorators: [
    (Story) => (
      <BottomOfScreen>
        <Story />
      </BottomOfScreen>
    ),
  ],
}

export const ForcedBottom: Story = {
  name: "Placement: bottom",
  args: { ...Default.args, placement: "bottom" },
  argTypes: Default.argTypes,
}

export const LongList: Story = {
  name: "Long list",
  args: {
    ...Default.args,
    items: Array.from({ length: 24 }, (_, index) => (index + 1) * 5),
    value: 60,
  },
  argTypes: Default.argTypes,
}

export const Placeholder: Story = {
  name: "Without a value",
  args: { ...Default.args, value: undefined, placeholder: "Choose duration" },
  argTypes: Default.argTypes,
}

export const Disabled: Story = {
  name: "Disabled",
  args: { ...Default.args, disabled: true },
  argTypes: Default.argTypes,
}
