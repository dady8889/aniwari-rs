import type { AnimeInfo } from "@/services/anime/types";

/** The time zone that broadcast days are shown in. */
export type ScheduleTimeZone = "local" | "jst";

export const DEFAULT_SCHEDULE_TIME_ZONE: ScheduleTimeZone = "local";

/** Ordered like `Date.getDay()`. */
const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export type Weekday = (typeof WEEKDAYS)[number];

/** Japan has no daylight saving time. */
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** The same moment, whose UTC fields read as the time in Japan. */
const toJst = (date: Date) => new Date(date.getTime() + JST_OFFSET_MS);

/** Day of the week of a moment, as seen in the given time zone. */
export const getWeekday = (date: Date, timeZone: ScheduleTimeZone): Weekday =>
  WEEKDAYS[timeZone === "jst" ? toJst(date).getUTCDay() : date.getDay()];

/** Broadcast day and time in Japan of an episode airing at the given moment. */
export const toBroadcast = (
  airingAt: Date,
): Pick<AnimeInfo, "broadcastDay" | "broadcastTime"> => ({
  broadcastDay: getWeekday(airingAt, "jst"),
  broadcastTime: toJst(airingAt).toISOString().slice(11, 16),
});

/**
 * Day of the week that the anime airs on in the given time zone. Without a
 * known time the day cannot be converted, so it stays the one in Japan.
 */
export const getBroadcastDay = (
  {
    broadcastDay,
    broadcastTime,
  }: Pick<AnimeInfo, "broadcastDay" | "broadcastTime">,
  timeZone: ScheduleTimeZone,
  now = new Date(),
): string | undefined => {
  if (timeZone === "jst") return broadcastDay;

  const weekday = WEEKDAYS.findIndex((day) => day === broadcastDay);
  const time = /^(\d{1,2}):(\d{2})$/.exec(broadcastTime ?? "");
  if (weekday < 0 || !time) return broadcastDay;

  // The broadcast of the coming week, since the local offset changes with
  // daylight saving time
  const today = toJst(now);
  const airingAt = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate() + ((weekday - today.getUTCDay() + 7) % 7),
    Number(time[1]),
    Number(time[2]),
  );
  return getWeekday(new Date(airingAt - JST_OFFSET_MS), "local");
};
