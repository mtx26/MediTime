import { expect, it } from "vitest";
import { deviceSettings } from "../src";

it("tells the server the time zone once and the language whenever it changes", () => {
  expect(deviceSettings(undefined, "fr")).toBeNull();
  expect(deviceSettings({ timeZone: null, language: null }, "fr")).toEqual({ timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, language: "fr" });
  expect(deviceSettings({ timeZone: "Europe/Brussels", language: "fr" }, "de")).toEqual({ language: "de" });
  expect(deviceSettings({ timeZone: "Europe/Brussels", language: "de" }, "de")).toBeNull();
});
