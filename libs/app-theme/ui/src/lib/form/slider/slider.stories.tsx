/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { ComponentProps, FunctionComponent, useEffect, useState } from "react"
import styled from "styled-components"
import type { Meta, StoryObj } from "@storybook/react"
import { action } from "storybook/actions"
import { storybookHelper } from "app-theme/utils"
import { ButtonSize, ButtonType } from "app-theme/models"
import { Button } from "../../button/button"
import { Typography } from "../../typography/typography"
import { Slider } from "./slider"

const Decorator = styled.div`
  display: flex;
  flex-direction: column;
  align-self: center;
  justify-self: center;
  width: 54rem;
  gap: 2.4rem;
`

const ControlledSlider: FunctionComponent<ComponentProps<typeof Slider>> = ({
  value: initialValue,
  onChange,
  ...props
}) => {
  const [value, setValue] = useState(initialValue)

  useEffect(() => {
    setValue(initialValue)
  }, [initialValue])

  return (
    <Slider
      {...props}
      value={value}
      onChange={(nextValue) => {
        setValue(nextValue)
        onChange(nextValue)
      }}
    />
  )
}

const meta: Meta<typeof Slider> = {
  title: "UI/Slider",
  component: Slider,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "The `<Slider>` component lets users pick one value from a discrete range.\n\n" +
          "`min`, `max` and `step` come from the data source, so any range can be rendered. " +
          "Each step is drawn as a separate segment; ranges with more than 20 steps use a continuous track.\n\n" +
          "The min and max labels are always visible. The current value is shown above the handle, " +
          "unless it is equal to min or max.\n\n" +
          "The component is controlled. `onChange` is called on every step while the handle moves " +
          "(e.g. to preview the value on a device), `onChangeEnd` once the handle is released or a key press ends. " +
          "Saving the value (e.g. with an Apply button) is up to the consumer.\n\n" +
          "On hover, the filled part and the handle darken, and the track previews what a click would set: " +
          "the segment under the pointer changes its state (an empty one fills up to its end, a filled one empties " +
          "from its start), and the target value is shown above the track (`showHoverValue`, on by default). " +
          "Dragging the handle uses the nearest value. Keyboard focus draws a black border around the handle.",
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
  render: (args) => <ControlledSlider {...args} />,
}

export default meta

type Story = StoryObj<typeof Slider>

export const Default: Story = {
  name: "Default",
  args: {
    min: 1,
    max: 10,
    step: 1,
    value: 6,
    disabled: false,
    showHoverValue: true,
    onChange: action("onChange"),
    onChangeEnd: action("onChangeEnd"),
  },
  argTypes: {
    min: storybookHelper
      .assignCategory("Functional")
      .addDescription("Lowest value, provided by the data source.")
      .apply({ control: "number" }),
    max: storybookHelper
      .assignCategory("Functional")
      .addDescription("Highest value, provided by the data source.")
      .apply({ control: "number" }),
    step: storybookHelper
      .assignCategory("Functional")
      .addDescription("Distance between two consecutive values. Defaults to 1.")
      .apply({ control: "number" }),
    value: storybookHelper
      .assignCategory("Functional")
      .addDescription(
        "Current value. It is snapped to the nearest step within the range."
      )
      .apply({ control: "number" }),
    disabled: storybookHelper
      .assignCategory("Functional")
      .addDescription("Disables interaction with the slider.")
      .apply({ control: "boolean" }),
    showHoverValue: storybookHelper
      .assignCategory("Styles")
      .addDescription(
        "Shows, above the track, the value a click under the pointer would set. Defaults to true."
      )
      .apply({ control: "boolean" }),
    onChange: storybookHelper
      .assignCategory("Functional")
      .addDescription("Called on every step while the handle moves.")
      .apply(),
    onChangeEnd: storybookHelper
      .assignCategory("Functional")
      .addDescription("Called once the handle is released or a key press ends.")
      .apply(),
    formatValue: storybookHelper
      .assignCategory("Functional")
      .addDescription("Formats the min, max, current and hover value labels.")
      .apply(),
    className: storybookHelper.disableControl().apply(),
    "aria-label": storybookHelper.disableControl().apply(),
    "data-testid": storybookHelper.disableControl().apply(),
  },
  parameters: {
    docs: {
      source: {
        code: `<Slider min={1} max={10} value={value} onChange={setValue} />`,
      },
    },
  },
}

const PreviewCard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1.6rem;
`

const PreviewFooter = styled.div`
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
`

const PreviewInfo = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
`

const SliderWithPreview: FunctionComponent = () => {
  const [savedValue, setSavedValue] = useState(6)
  const [value, setValue] = useState(savedValue)
  const [previewedValue, setPreviewedValue] = useState<number>()

  return (
    <PreviewCard>
      <Slider
        min={1}
        max={10}
        value={value}
        onChange={(nextValue) => {
          setValue(nextValue)
          setPreviewedValue(nextValue)
          action("preview")(nextValue)
        }}
        onChangeEnd={action("onChangeEnd")}
      />
      <PreviewFooter>
        <PreviewInfo>
          <Typography.P3>
            Previewed on device: {previewedValue ?? "–"}
          </Typography.P3>
          <Typography.P3>Saved on device: {savedValue}</Typography.P3>
        </PreviewInfo>
        <Button
          type={ButtonType.Primary}
          size={ButtonSize.Medium}
          disabled={value === savedValue}
          onClick={() => {
            setSavedValue(value)
            action("apply")(value)
          }}
        >
          Apply
        </Button>
      </PreviewFooter>
    </PreviewCard>
  )
}

export const WithPreview: Story = {
  name: "With preview and Apply",
  render: () => <SliderWithPreview />,
  parameters: {
    docs: {
      description: {
        story:
          "Moving the handle previews each step on the device (`onChange`), but nothing is saved. " +
          "Apply is enabled only when the value differs from the saved one and saves it.",
      },
      source: {
        code: `<Slider
  min={min}
  max={max}
  value={draft}
  onChange={(value) => {
    setDraft(value)
    preview(value)
  }}
/>
<Button disabled={draft === saved} onClick={() => save(draft)}>Apply</Button>`,
      },
    },
  },
}

export const AtMax: Story = {
  name: "Value at max",
  args: { ...Default.args, value: 10 },
  argTypes: Default.argTypes,
}

export const AtMin: Story = {
  name: "Value at min",
  args: { ...Default.args, value: 1 },
  argTypes: Default.argTypes,
}

export const CustomStep: Story = {
  name: "Custom range and step (0–100, step 10)",
  args: { ...Default.args, min: 0, max: 100, step: 10, value: 40 },
  argTypes: Default.argTypes,
}

export const ShortRange: Story = {
  name: "Short range (1–3)",
  args: { ...Default.args, min: 1, max: 3, value: 2 },
  argTypes: Default.argTypes,
}

export const Continuous: Story = {
  name: "Many steps (0–100, step 1)",
  args: { ...Default.args, min: 0, max: 100, step: 1, value: 35 },
  argTypes: Default.argTypes,
}

export const WithoutHoverValue: Story = {
  name: "Without hover value",
  args: { ...Default.args, showHoverValue: false },
  argTypes: Default.argTypes,
}

export const Disabled: Story = {
  name: "Disabled",
  args: { ...Default.args, disabled: true },
  argTypes: Default.argTypes,
}
