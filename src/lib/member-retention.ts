const jstOffset = 9 * 60 * 60 * 1000;
const retentionMonths = 6;

export function memberDeletionAvailableAt(disabledAt?: string) {
  const timestamp = Date.parse(disabledAt ?? "");
  if (!Number.isFinite(timestamp)) return null;

  // Work in JST calendar fields while retaining the original clock time.
  const date = new Date(timestamp + jstOffset);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + retentionMonths);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  const availableAt = date.getTime() - jstOffset;
  return Number.isFinite(availableAt) ? availableAt : null;
}
