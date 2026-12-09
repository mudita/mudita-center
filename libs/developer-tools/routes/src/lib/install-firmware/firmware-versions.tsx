/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { FunctionComponent, ReactNode, useMemo, useState } from "react"
import styled, { css } from "styled-components"
import { formatBytes } from "app-theme/ui"
import {
  DeveloperTokenError,
  FirmwareRelease,
  FirmwareVersionAction,
  getFirmwareChannelTabs,
  getFirmwareVersionAction,
  isBelowMinVersion,
  isChannelGroup,
  isInstalledFirmwareVersion,
  useFirmwareChannelsQuery,
  useFirmwareReleasesQuery,
} from "developer-tools/feature"

const ALL_CHANNELS = ""

// The picked channel outlives the list, which is unmounted while the device restarts.
const pickedChannels = new Map<string, { tabId: string; subChannel: string }>()

const actionLabels: Record<FirmwareVersionAction, string> = {
  [FirmwareVersionAction.Install]: "Install",
  [FirmwareVersionAction.Downgrade]: "Downgrade",
  [FirmwareVersionAction.Reinstall]: "Reinstall",
  [FirmwareVersionAction.Blocked]: "Blocked",
}

interface Props {
  product: string
  // install: OS update packages; flash: versions with a flashing image.
  mode?: "install" | "flash"
  // Shown at the right end of the channel row, e.g. a button to use a local file.
  toolbarAction?: ReactNode
  installedVersion?: string
  bootloaderVersion?: string
  // The lowest version the device can install; older ones are blocked.
  minVersion?: string
  disabled?: boolean
  // Why installing is disabled, shown above the versions.
  disabledReason?: string
  onInstall: (release: FirmwareRelease) => void
}

export const FirmwareVersions: FunctionComponent<Props> = ({
  product,
  mode = "install",
  toolbarAction,
  installedVersion,
  bootloaderVersion,
  minVersion,
  disabled,
  disabledReason,
  onInstall,
}) => {
  const channelsQuery = useFirmwareChannelsQuery()
  const tabs = useMemo(
    () =>
      getFirmwareChannelTabs(
        channelsQuery.data,
        product,
        mode === "flash" ? "images" : "versions"
      ),
    [channelsQuery.data, mode, product]
  )
  const pickedKey = `${product}:${mode}`
  const [pickedTabId, setTabId] = useState(
    () => pickedChannels.get(pickedKey)?.tabId
  )
  const [subChannel, setSubChannel] = useState(
    () => pickedChannels.get(pickedKey)?.subChannel ?? ALL_CHANNELS
  )
  const pickChannel = (tabId: string, subChannel: string) => {
    pickedChannels.set(pickedKey, { tabId, subChannel })
    setTabId(tabId)
    setSubChannel(subChannel)
  }

  // Until a channel is picked, the first one with versions of the product is shown.
  const tabId =
    pickedTabId ?? (tabs.find((tab) => tab.versions > 0) ?? tabs[0])?.id

  const tab = tabs.find((item) => item.id === tabId)
  const isGroup = tab ? isChannelGroup(tab.id) : false
  const channels = useMemo(() => {
    if (!tab) {
      return []
    }
    return isGroup && subChannel ? [subChannel] : tab.channels
  }, [isGroup, subChannel, tab])

  const releasesQuery = useFirmwareReleasesQuery(product, channels)
  const releases =
    mode === "flash"
      ? releasesQuery.data?.filter((release) => release.image)
      : releasesQuery.data
  const what = mode === "flash" ? "images" : "versions"

  const isTokenError = [channelsQuery.error, releasesQuery.error].some(
    (error) => error instanceof DeveloperTokenError
  )

  const pickTab = (id: string) => pickChannel(id, ALL_CHANNELS)

  return (
    <Wrapper>
      <Toolbar>
        <Tabs role="tablist" aria-label="Channel">
          {tabs.map((item) => (
            <Tab
              key={item.id}
              role="tab"
              aria-selected={item.id === tabId}
              $active={item.id === tabId}
              onClick={() => pickTab(item.id)}
              data-testid={`developer-tools-channel-${item.id}`}
            >
              {item.label}
              <Count $active={item.id === tabId}>{item.versions}</Count>
            </Tab>
          ))}
        </Tabs>
        {isGroup && tab && (
          <SelectWrapper>
            <SelectLabel htmlFor="developer-tools-sub-channel">
              {tab.id === "qa-" ? "QA channel" : "Dev channel"}
            </SelectLabel>
            <Select
              id="developer-tools-sub-channel"
              value={subChannel}
              onChange={(event) =>
                tabId && pickChannel(tabId, event.target.value)
              }
            >
              <option value={ALL_CHANNELS}>
                All ({tab.channels.length} channels)
              </option>
              {tab.channels.map((channel) => (
                <option key={channel} value={channel}>
                  {channel} ·{" "}
                  {channelsQuery.data?.channels[channel]?.[product]?.versions ??
                    0}
                </option>
              ))}
            </Select>
            <SelectArrow viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 9l6 6 6-6" />
            </SelectArrow>
          </SelectWrapper>
        )}
        {toolbarAction && <ToolbarAction>{toolbarAction}</ToolbarAction>}
      </Toolbar>
      <Table>
        <Row as="div" $header>
          <span>{mode === "flash" ? "Image" : "Version"}</span>
          <span>Published</span>
          <span>Size</span>
          <span>{mode === "flash" ? "" : "Min bootloader"}</span>
          <span />
        </Row>
        {disabled && disabledReason && <Note>{disabledReason}</Note>}
        {isTokenError ? (
          <Note>Enter a valid developer token above to see the {what}.</Note>
        ) : (
          <>
            {channelsQuery.isError && (
              <Note>Channels could not be read from the release server.</Note>
            )}
            {releasesQuery.isError && (
              <Note>The {what} could not be read from the release server.</Note>
            )}
          </>
        )}
        {releasesQuery.isLoading && <Note>Loading {what}…</Note>}
        {!isTokenError &&
          tab &&
          (channels.length === 0 || releases?.length === 0) && (
            <Note>
              No {what} of {product} in this channel.
            </Note>
          )}
        {releases?.map((release) => {
          const minBootloader = release.build?.min_bootloader_version
          const action = getFirmwareVersionAction(
            release.version,
            installedVersion,
            minBootloader,
            bootloaderVersion,
            minVersion
          )
          const blocked = action === FirmwareVersionAction.Blocked
          return (
            <Row key={`${release.channel}/${release.version}`}>
              <VersionCell>
                <VersionText>
                  <strong>{release.version}</strong>
                  {channels.length > 1 && <small>{release.channel}</small>}
                </VersionText>
                {release.isLatest && <Label $kind="latest">Latest</Label>}
                {isInstalledFirmwareVersion(
                  release.version,
                  installedVersion
                ) && <Label $kind="installed">Installed</Label>}
              </VersionCell>
              <Muted>{release.published_at.slice(0, 10)}</Muted>
              <Muted>
                {formatBytes(
                  mode === "flash" && release.image
                    ? release.image.size
                    : release.size
                )}
              </Muted>
              <Muted
                $warning={
                  blocked && !isBelowMinVersion(release.version, minVersion)
                }
              >
                {mode === "flash" ? "" : (minBootloader ?? "–")}
              </Muted>
              <ActionButton
                type="button"
                disabled={disabled || blocked}
                $primary={action === FirmwareVersionAction.Install}
                title={
                  blocked
                    ? isBelowMinVersion(release.version, minVersion)
                      ? `Versions below ${minVersion} cannot be installed on this device`
                      : `Requires bootloader ${minBootloader}, the device has ${bootloaderVersion}`
                    : undefined
                }
                onClick={() => onInstall(release)}
                data-testid="developer-tools-install-button"
              >
                {mode === "flash" && !blocked ? "Flash" : actionLabels[action]}
              </ActionButton>
            </Row>
          )
        })}
      </Table>
    </Wrapper>
  )
}

const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.app.space.lg};
  width: 100%;
`

const Toolbar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.app.space.md};
  flex-wrap: wrap;
`

const ToolbarAction = styled.div`
  margin-left: auto;
`

const Tabs = styled.div`
  display: flex;
  gap: 0.2rem;
  padding: ${({ theme }) => theme.app.space.xs};
  border-radius: ${({ theme }) => theme.app.radius.md};
  background: ${({ theme }) => theme.app.color.grey5};
`

const Tab = styled.button<{ $active: boolean }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.app.space.sm};
  height: 3.4rem;
  padding: 0 ${({ theme }) => theme.app.space.lg};
  border: 0;
  border-radius: 0.6rem;
  font-family: inherit;
  font-size: 1.4rem;
  font-weight: ${({ theme }) => theme.app.fontWeight.bold};
  cursor: pointer;
  background: transparent;
  color: ${({ theme }) => theme.app.color.grey2};

  ${({ $active, theme }) =>
    $active &&
    css`
      background: ${theme.app.color.white};
      color: ${theme.app.color.black};
      box-shadow: 0 0.1rem 0.3rem ${theme.app.color.blackAlpha.light};
    `}
`

const Count = styled.span<{ $active: boolean }>`
  min-width: 2rem;
  padding: 0 0.6rem;
  border-radius: 1rem;
  font-size: 1.1rem;
  line-height: 1.8rem;
  background: ${({ $active, theme }) =>
    $active ? theme.app.color.grey1 : theme.app.color.grey4};
  color: ${({ $active, theme }) =>
    $active ? theme.app.color.white : theme.app.color.grey1};
`

const SelectWrapper = styled.div`
  position: relative;
  width: 26rem;
`

const SelectLabel = styled.label`
  position: absolute;
  left: 1.4rem;
  top: 0.4rem;
  font-size: 1rem;
  font-weight: ${({ theme }) => theme.app.fontWeight.bold};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.app.color.grey2};
  pointer-events: none;
`

const Select = styled.select`
  appearance: none;
  width: 100%;
  height: 4.2rem;
  padding: 1.4rem 4rem 0 1.3rem;
  border: 0.1rem solid ${({ theme }) => theme.app.color.grey4};
  border-radius: ${({ theme }) => theme.app.radius.md};
  font-family: inherit;
  font-size: 1.4rem;
  font-weight: ${({ theme }) => theme.app.fontWeight.bold};
  background: ${({ theme }) => theme.app.color.white};
  cursor: pointer;
`

const SelectArrow = styled.svg`
  position: absolute;
  right: 1.4rem;
  top: 1.3rem;
  width: 1.6rem;
  height: 1.6rem;
  fill: none;
  stroke: ${({ theme }) => theme.app.color.grey1};
  stroke-width: 2;
  pointer-events: none;
`

const Table = styled.div`
  border: 0.1rem solid ${({ theme }) => theme.app.color.grey7};
  border-radius: 0.6rem;
  overflow: hidden;
`

const Row = styled.div<{ $header?: boolean }>`
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) 11rem 9rem 15rem 13rem;
  gap: ${({ theme }) => theme.app.space.md};
  align-items: center;
  padding: 1.1rem ${({ theme }) => theme.app.space.lg};
  font-size: 1.4rem;

  & + & {
    border-top: 0.1rem solid ${({ theme }) => theme.app.color.grey7};
  }

  ${({ $header, theme }) =>
    $header
      ? css`
          padding-top: 1rem;
          padding-bottom: 1rem;
          background: ${theme.app.color.grey5};
          font-size: 1.1rem;
          font-weight: ${theme.app.fontWeight.bold};
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: ${theme.app.color.grey2};
        `
      : css`
          &:hover {
            background: ${theme.app.color.grey6};
          }
        `}
`

const VersionCell = styled.span`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.app.space.sm};
  min-width: 0;
`

const VersionText = styled.span`
  display: flex;
  flex-direction: column;
  min-width: 0;

  strong {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  small {
    font-size: 1.2rem;
    color: ${({ theme }) => theme.app.color.grey2};
  }
`

const Label = styled.span<{ $kind: "latest" | "installed" }>`
  flex-shrink: 0;
  padding: 0.2rem 0.6rem;
  border-radius: ${({ theme }) => theme.app.radius.sm};
  font-size: 1rem;
  font-weight: ${({ theme }) => theme.app.fontWeight.bold};
  letter-spacing: 0.06em;
  text-transform: uppercase;
  background: ${({ $kind, theme }) =>
    $kind === "latest" ? theme.app.color.blue4 : theme.app.color.green};
  color: ${({ $kind, theme }) =>
    $kind === "latest" ? theme.app.color.blue1 : theme.app.color.grey0};
`

const Muted = styled.span<{ $warning?: boolean }>`
  color: ${({ $warning, theme }) =>
    $warning ? theme.app.color.red : theme.app.color.grey2};
`

const ActionButton = styled.button<{ $primary: boolean }>`
  height: 3.2rem;
  border-radius: ${({ theme }) => theme.app.radius.sm};
  font-family: inherit;
  font-size: 1.1rem;
  font-weight: ${({ theme }) => theme.app.fontWeight.bold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  cursor: pointer;
  border: 0.1rem solid ${({ theme }) => theme.app.color.grey1};
  background: ${({ $primary, theme }) =>
    $primary ? theme.app.color.grey1 : theme.app.color.white};
  color: ${({ $primary, theme }) =>
    $primary ? theme.app.color.white : theme.app.color.grey1};

  &:disabled {
    cursor: not-allowed;
    border-color: ${({ theme }) => theme.app.color.grey4};
    background: ${({ theme }) => theme.app.color.grey5};
    color: ${({ theme }) => theme.app.color.grey3};
  }
`

const Note = styled.div`
  padding: ${({ theme }) => theme.app.space.lg};
  font-size: 1.4rem;
  color: ${({ theme }) => theme.app.color.grey2};

  & + & {
    border-top: 0.1rem solid ${({ theme }) => theme.app.color.grey7};
  }
`
