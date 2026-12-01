/**
 * Copyright (c) Mudita sp. z o.o. All rights reserved.
 * For licensing, see https://github.com/mudita/mudita-center/blob/master/LICENSE.md
 */

import { Contact } from "devices/common/models"
import { countContactsDuplicates } from "./count-contacts-duplicates"

const contact = (
  contactId: string,
  numbers: { phoneNumber: string; unified?: string }[]
): Contact =>
  ({
    contactId,
    phoneNumbers: numbers.map(({ phoneNumber, unified }, index) => ({
      id: `${contactId}-${index}`,
      phoneNumber,
      unifiedPhoneNumber: unified,
    })),
  }) as unknown as Contact

const withUnified = (contactId: string, number: string) =>
  contact(contactId, [{ phoneNumber: number, unified: number }])

describe("countContactsDuplicates", () => {
  it("counts the groups when the check can run", () => {
    const contacts = [
      withUnified("1", "+447700900000"),
      withUnified("2", "+447700900000"),
      withUnified("3", "+447700900001"),
    ]

    expect(countContactsDuplicates(contacts, true)).toBe(1)
  })

  it("counts a group once, however many contacts it caught", () => {
    // One per group, not one per contact in it: the figure is read against
    // the Manage duplicates screen, which shows a row per group.
    const contacts = [
      withUnified("1", "+447700900000"),
      withUnified("2", "+447700900000"),
      withUnified("3", "+447700900000"),
      withUnified("4", "+447700900001"),
      withUnified("5", "+447700900001"),
    ]

    expect(countContactsDuplicates(contacts, true)).toBe(2)
  })

  it("reports zero when the check runs and finds nothing", () => {
    const contacts = [
      withUnified("1", "+447700900000"),
      withUnified("2", "+447700900001"),
    ]

    expect(countContactsDuplicates(contacts, false)).toBeUndefined()
    expect(countContactsDuplicates(contacts, true)).toBe(0)
  })

  it("gives no answer when the device does not manage duplicates", () => {
    const contacts = [
      withUnified("1", "+447700900000"),
      withUnified("2", "+447700900000"),
    ]

    expect(countContactsDuplicates(contacts, false)).toBeUndefined()
  })

  it("gives no answer when no number carries a unified form", () => {
    // What a device below the supported API version returns: the numbers are
    // there, the form the detection matches on is not.
    const contacts = [
      contact("1", [{ phoneNumber: "+447700900000" }]),
      contact("2", [{ phoneNumber: "+447700900000" }]),
    ]

    expect(countContactsDuplicates(contacts, true)).toBeUndefined()
  })

  it("still answers when only some numbers carry a unified form", () => {
    const contacts = [
      withUnified("1", "+447700900000"),
      contact("2", [{ phoneNumber: "+447700900000" }]),
    ]

    expect(countContactsDuplicates(contacts, true)).toBe(0)
  })

  it("answers zero for an address book with no phone numbers at all", () => {
    const contacts = [contact("1", []), contact("2", [])]

    expect(countContactsDuplicates(contacts, true)).toBe(0)
  })

  it("steps over a contact that has no phone numbers field at all", () => {
    // The device returns such contacts, and they take no part in matching.
    const contacts = [
      withUnified("1", "+447700900000"),
      withUnified("2", "+447700900000"),
      { contactId: "3" } as unknown as Contact,
    ]

    expect(countContactsDuplicates(contacts, true)).toBe(1)
  })

  it("answers zero for an empty address book", () => {
    expect(countContactsDuplicates([], true)).toBe(0)
  })
})
