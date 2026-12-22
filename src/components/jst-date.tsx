import { jstDateParts } from "@/lib/task-dates";

export function JstDate({ value, className }: { value: string; className?: string }) {
  const { date, day, weekday, time } = jstDateParts(value);
  const weekdayColor = day === 6 ? "font-semibold text-saturday" : day === 0 ? "font-semibold text-sunday" : undefined;
  return (
    <time dateTime={time ? `${value}+09:00` : value} className={className}>
      {date}<span className={weekdayColor}>（{weekday}）</span>{time && ` ${time}`}
    </time>
  );
}
