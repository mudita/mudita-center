/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { FunctionComponent, useState } from "react"
import styled from "styled-components"
import { AppActions } from "app-utils/renderer"
import { FirmwareFileError, FirmwareFileInfo } from "developer-tools/feature"

export interface PickedFirmwareFile extends FirmwareFileInfo {
  path: string
  name: string
  size: number
}

interface Props {
  extensions: string[]
  disabled?: boolean
  inspect: (path: string) => Promise<FirmwareFileInfo & { size: number }>
  // Copies the package for the update flow and starts it; throws a FirmwareFileError to refuse it.
  onInstall: (file: PickedFirmwareFile) => Promise<void>
}

// Installs a package from disk with the same OS update flow, without publishing it.
export const InstallFromFile: FunctionComponent<Props> = ({
  extensions,
  disabled,
  inspect,
  onInstall,
}) => {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  const pickFile = async () => {
    setError(undefined)
    const [path] = await AppActions.openFileDialog({
      title: "Install firmware from file",
      filters: [{ name: "Firmware package", extensions }],
      properties: ["openFile"],
    })
    if (!path) {
      return
    }
    setBusy(true)
    try {
      const info = await inspect(path)
      const name = path.split(/[\\/]/).pop() as string
      await onInstall({ ...info, path, name })
    } catch (caught) {
      setError(
        caught instanceof FirmwareFileError
          ? caught.message
          : "The package could not be prepared"
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Wrapper>
      <Button
        type="button"
        disabled={disabled || busy}
        onClick={() => void pickFile()}
        title={`Install a local package (${extensions.map((e) => `.${e}`).join(", ")}) under the version it contains`}
        data-testid="developer-tools-install-from-file"
      >
        {busy ? "Reading package…" : "Install from file…"}
      </Button>
      {error && <Hint>{error}</Hint>}
    </Wrapper>
  )
}

const Wrapper = styled.div`
  display: flex;
  flex-wrap: wrap;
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
