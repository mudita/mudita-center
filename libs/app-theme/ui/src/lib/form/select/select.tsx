/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import {
  KeyboardEvent,
  MouseEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react"
import styled, { css } from "styled-components"
import {
  IconSize,
  IconType,
  SelectPlacement,
  SelectTestIds,
} from "app-theme/models"
import { Typography } from "../../typography/typography"
import { Icon } from "../../icon/icon"
import {
  getNextHighlightedIndex,
  getSelectListHeight,
  resolveSelectPlacement,
  SELECT_LIST_MAX_HEIGHT,
  SELECT_OPTION_HEIGHT,
} from "./select.helpers"

export interface SelectProps<T> {
  /** Options to choose from, as provided by the data source. */
  items: T[]
  /** Currently selected option. */
  value: T | undefined
  onChange: (item: T) => void
  /** Text displayed for an option, both in the field and in the list. */
  formatItem: (item: T) => string
  /** Unique key of an option. Defaults to `String(item)`. */
  getItemKey?: (item: T) => string | number
  /** Side on which the list opens. "auto" chooses it based on the available space. */
  placement?: SelectPlacement
  disabled?: boolean
  /** Text displayed in the field when no option is selected. */
  placeholder?: string
  className?: string
  "aria-label"?: string
  "data-testid"?: string
}

const getRootFontSize = () => {
  return parseFloat(getComputedStyle(document.documentElement).fontSize) || 10
}

export const Select = <T,>({
  items,
  value,
  onChange,
  formatItem,
  getItemKey = String,
  placement = "auto",
  disabled,
  placeholder,
  className,
  "aria-label": ariaLabel,
  "data-testid": dataTestId,
}: SelectProps<T>) => {
  const id = useId()
  const listId = `${id}-list`
  const wrapperRef = useRef<HTMLDivElement>(null)
  const fieldRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [opened, setOpened] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(-1)
  const [resolvedPlacement, setResolvedPlacement] =
    useState<Exclude<SelectPlacement, "auto">>("bottom")

  const selectedKey = value === undefined ? undefined : getItemKey(value)
  const selectedIndex = items.findIndex(
    (item) => getItemKey(item) === selectedKey
  )
  const getOptionId = (index: number) => `${id}-option-${index}`

  const open = () => {
    if (disabled || items.length === 0) {
      return
    }
    const rect = fieldRef.current?.getBoundingClientRect()
    setResolvedPlacement(
      resolveSelectPlacement({
        placement,
        spaceAbove: rect?.top ?? 0,
        spaceBelow: window.innerHeight - (rect?.bottom ?? 0),
        listHeight: getSelectListHeight(items.length) * getRootFontSize(),
      })
    )
    setHighlightedIndex(selectedIndex >= 0 ? selectedIndex : 0)
    setOpened(true)
  }

  const close = () => {
    setOpened(false)
    setHighlightedIndex(-1)
  }

  const select = (item: T) => {
    close()
    if (getItemKey(item) !== selectedKey) {
      onChange(item)
    }
  }

  const handleFieldClick = () => {
    if (opened) {
      close()
    } else {
      open()
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!opened) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault()
        open()
      }
      return
    }

    switch (event.key) {
      case "Escape":
        event.preventDefault()
        close()
        return
      case "Tab":
        close()
        return
      case "Enter":
      case " ":
        event.preventDefault()
        if (items[highlightedIndex] !== undefined) {
          select(items[highlightedIndex])
        }
        return
    }

    const nextIndex = getNextHighlightedIndex(
      event.key,
      highlightedIndex,
      items.length
    )
    if (nextIndex !== undefined) {
      event.preventDefault()
      setHighlightedIndex(nextIndex)
    }
  }

  const handleListMouseDown = (event: MouseEvent) => {
    // Keeps the focus on the field (also when the scrollbar is dragged),
    // so the list stays open and the keyboard keeps working after a click.
    event.preventDefault()
  }

  useEffect(() => {
    if (!opened) {
      return
    }
    const handleOutsideClick = (event: globalThis.MouseEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setOpened(false)
        setHighlightedIndex(-1)
      }
    }
    document.addEventListener("mousedown", handleOutsideClick)
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick)
    }
  }, [opened])

  useEffect(() => {
    if (!opened || highlightedIndex < 0) {
      return
    }
    const option = listRef.current?.children[highlightedIndex]
    option?.scrollIntoView?.({ block: "nearest" })
  }, [opened, highlightedIndex])

  return (
    <Wrapper ref={wrapperRef} className={className} data-testid={dataTestId}>
      <Field
        ref={fieldRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={opened}
        aria-controls={listId}
        aria-label={ariaLabel}
        aria-activedescendant={
          opened && highlightedIndex >= 0
            ? getOptionId(highlightedIndex)
            : undefined
        }
        disabled={disabled}
        onClick={handleFieldClick}
        onKeyDown={handleKeyDown}
        onBlur={close}
        $opened={opened}
        data-testid={SelectTestIds.Field}
      >
        <Typography.P1
          color={value === undefined ? "grey3" : "black"}
          lines={1}
        >
          {value === undefined ? (placeholder ?? "") : formatItem(value)}
        </Typography.P1>
        <FieldIcon type={IconType.Dropdown} size={IconSize.Medium} />
      </Field>
      {opened && (
        <List
          ref={listRef}
          id={listId}
          role="listbox"
          onMouseDown={handleListMouseDown}
          $placement={resolvedPlacement}
          data-testid={SelectTestIds.List}
        >
          {items.map((item, index) => {
            const selected = index === selectedIndex
            return (
              <Option
                key={getItemKey(item)}
                id={getOptionId(index)}
                role="option"
                aria-selected={selected}
                $highlighted={index === highlightedIndex}
                onMouseEnter={() => setHighlightedIndex(index)}
                onClick={() => select(item)}
                data-testid={SelectTestIds.Option}
              >
                <Typography.P1 color={"black"} lines={1}>
                  {formatItem(item)}
                </Typography.P1>
                {selected && (
                  <Icon type={IconType.CheckBold} size={IconSize.Small} />
                )}
              </Option>
            )
          })}
        </List>
      )}
    </Wrapper>
  )
}

const Wrapper = styled.div`
  position: relative;
  width: 100%;
`

const FieldIcon = styled(Icon)`
  flex-shrink: 0;
  transition: transform 0.2s ease-in-out;
`

const Field = styled.button<{ $opened: boolean }>`
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.app.space.sm};
  width: 100%;
  height: 4rem;
  padding: 0 ${({ theme }) => theme.app.space.md} 0
    ${({ theme }) => theme.app.space.xl};
  border: 0.1rem solid ${({ theme }) => theme.app.color.grey4};
  border-radius: ${({ theme }) => theme.app.radius.sm};
  background-color: ${({ theme }) => theme.app.color.white};
  cursor: pointer;
  text-align: left;
  transition: border-color 0.15s ease-in-out;

  &:hover,
  &:focus-visible {
    border-color: ${({ theme }) => theme.app.color.grey3};
    outline: none;
  }

  ${({ $opened }) =>
    $opened &&
    css`
      border-color: ${({ theme }) => theme.app.color.grey3};

      ${FieldIcon} {
        transform: rotate(180deg);
      }
    `}

  &:disabled {
    cursor: not-allowed;
    background-color: ${({ theme }) => theme.app.color.grey5};
    border-color: ${({ theme }) => theme.app.color.grey4};

    p,
    ${FieldIcon} {
      color: ${({ theme }) => theme.app.color.grey3};
    }
  }
`

const List = styled.ul<{ $placement: Exclude<SelectPlacement, "auto"> }>`
  position: absolute;
  left: 0;
  right: 0;
  z-index: 10;
  margin: 0;
  padding: ${({ theme }) => theme.app.space.xs} 0;
  list-style: none;
  max-height: ${SELECT_LIST_MAX_HEIGHT}rem;
  overflow-y: auto;
  border: 0.1rem solid ${({ theme }) => theme.app.color.grey4};
  border-radius: ${({ theme }) => theme.app.radius.sm};
  background-color: ${({ theme }) => theme.app.color.white};
  box-shadow: 0 0.4rem 1.6rem ${({ theme }) => theme.app.color.blackAlpha.light};

  ${({ $placement }) =>
    $placement === "top"
      ? css`
          bottom: calc(100% + 0.2rem);
        `
      : css`
          top: calc(100% + 0.2rem);
        `}
`

const Option = styled.li<{ $highlighted: boolean }>`
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.app.space.sm};
  height: ${SELECT_OPTION_HEIGHT}rem;
  padding: 0 ${({ theme }) => theme.app.space.lg} 0
    ${({ theme }) => theme.app.space.xl};
  cursor: pointer;
  background-color: ${({ theme, $highlighted }) =>
    $highlighted ? theme.app.color.grey5 : "transparent"};
`
