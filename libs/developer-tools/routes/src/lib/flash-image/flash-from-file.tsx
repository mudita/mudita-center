/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { FunctionComponent, useState } from "react"
import styled from "styled-components"
import { platform } from "app-utils/common"
import { Platform } from "app-utils/models"
import { AppActions } from "app-utils/renderer"
import { isBelowMinVersion } from "developer-tools/feature"

// The flashing script on Windows takes a .tar.gz image; elsewhere a .tar.xz one.
const IMAGE_EXTENSION = platform === Platform.windows ? "gz" : "xz"

interface Props {
  minVersion: string
  disabled?: boolean
  onPick: (path: string, name: string) => void
}

// Picks a local Harmony image (*-image.tar.xz) to flash.
export const FlashFromFile: FunctionComponent<Props> = ({
  minVersion,
  disabled,
  onPick,
}) => {
  const [error, setError] = useState<string>()

  const pickImage = async () => {
    setError(undefined)
    const [path] = await AppActions.openFileDialog({
      title: "Flash Harmony image",
      filters: [{ name: "Harmony image", extensions: [IMAGE_EXTENSION] }],
      properties: ["openFile"],
    })
    if (!path) {
      return
    }
    const name = path.split(/[\\/]/).pop() as string
    // The compressed image is not read here: its name carries the version, as published.
    const version = name.match(/(\d+\.\d+\.\d+)/)?.[1]
    if (!version) {
      setError(
        `${name} has no version in its name: keep the published name (HarmonyOS-X.Y.Z-…), which shows it is ${minVersion} or newer`
      )
      return
    }
    if (isBelowMinVersion(version, minVersion)) {
      setError(
        `${version} is below ${minVersion}: the bootloader has to be swapped by hand`
      )
      return
    }
    onPick(path, name)
  }

  return (
    <Wrapper>
      {error && <Hint>{error}</Hint>}
      <Button
        type="button"
        disabled={disabled}
        onClick={() => void pickImage()}
        title={`Flash a local *-image.tar.${IMAGE_EXTENSION} (${minVersion} or newer)`}
        data-testid="developer-tools-flash-from-file"
      >
        Flash from file…
      </Button>
    </Wrapper>
  )
}

const Wrapper = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.app.space.md};
`

const Button = styled.button`
  height: 3.2rem;
  padding: 0 1.6rem;
  white-space: nowrap;
  border-radius: ${({ theme }) => theme.app.radius.sm};
  font-family: inherit;
  font-size: 1.1rem;
  font-weight: ${({ theme }) => theme.app.fontWeight.bold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  cursor: pointer;
  border: 0.1rem solid ${({ theme }) => theme.app.color.grey1};
  background: ${({ theme }) => theme.app.color.white};
  color: ${({ theme }) => theme.app.color.grey1};

  &:disabled {
    cursor: default;
    opacity: 0.4;
  }
`

const Hint = styled.span`
  font-size: 1.2rem;
  color: ${({ theme }) => theme.app.color.grey2};
`
