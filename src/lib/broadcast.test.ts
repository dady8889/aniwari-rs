import { afterEach, describe, expect, test } from "bun:test";
import { getBroadcastDay, getWeekday, toBroadcast } from "./broadcast";

const WINTER = new Date("2026-12-29T12:00:00Z");
const SUMMER = new Date("2026-07-01T12:00:00Z");

const originalTimeZone = process.env.TZ;

const airing = (broadcastDay: string, broadcastTime?: string) => ({
  broadcastDay,
  broadcastTime,
});

describe("getBroadcastDay", () => {
  afterEach(() => {
    process.env.TZ = originalTimeZone ?? "Etc/UTC";
  });

  test("keeps the day in Japan for JST", () => {
    process.env.TZ = "Europe/Prague";
    expect(getBroadcastDay(airing("Sunday", "00:30"), "jst", WINTER)).toBe(
      "Sunday",
    );
  });

  test("a night in Japan is still the day before in Europe", () => {
    process.env.TZ = "Europe/Prague";
    const day = (time: string) =>
      getBroadcastDay(airing("Sunday", time), "local", WINTER);
    expect(day("00:30")).toBe("Saturday");
    expect(day("16:30")).toBe("Sunday");
  });

  test("follows daylight saving time", () => {
    process.env.TZ = "Europe/Prague";
    // 8 hours behind Japan in winter, 7 in summer
    const slot = airing("Monday", "07:30");
    expect(getBroadcastDay(slot, "local", WINTER)).toBe("Sunday");
    expect(getBroadcastDay(slot, "local", SUMMER)).toBe("Monday");
  });

  test("a late evening in Japan is the day after further east", () => {
    process.env.TZ = "Pacific/Auckland";
    expect(getBroadcastDay(airing("Saturday", "23:00"), "local", WINTER)).toBe(
      "Sunday",
    );
  });

  test("does not convert a day without a time", () => {
    process.env.TZ = "America/New_York";
    expect(getBroadcastDay(airing("Monday"), "local", WINTER)).toBe("Monday");
    expect(getBroadcastDay({}, "local", WINTER)).toBeUndefined();
  });
});

test("toBroadcast tells the day and time in Japan", () => {
  expect(toBroadcast(new Date("2026-12-26T15:30:00Z"))).toEqual({
    broadcastDay: "Sunday",
    broadcastTime: "00:30",
  });
});

test("getWeekday in Japan", () => {
  expect(getWeekday(new Date("2026-12-26T14:59:00Z"), "jst")).toBe("Saturday");
  expect(getWeekday(new Date("2026-12-26T15:00:00Z"), "jst")).toBe("Sunday");
});
