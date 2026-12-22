const jstDate = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: "Asia/Tokyo" });
const displayDate = new Intl.DateTimeFormat("ja-JP", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "Asia/Tokyo",
});
const weekdays = ["日", "月", "火", "水", "木", "金", "土"];

export function todayInJst(now = new Date()) {
  return jstDate.format(now);
}

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function jstDateParts(value: string) {
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  const day = date.getUTCDay();
  return { date: displayDate.format(date), day, weekday: weekdays[day], time: value.slice(11, 16) };
}

export function isJstDateTime(value: unknown): value is string {
  return typeof value === "string" && isCalendarDate(value.slice(0, 10)) && /^T(?:[01]\d|2[0-3]):[0-5]\d$/.test(value.slice(10));
}

export function formatScheduleDateTime(value: string) {
  const { date, weekday, time } = jstDateParts(value);
  return `${date}（${weekday}）${time ? ` ${time}` : ""}`;
}
