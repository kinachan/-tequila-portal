/** @param {{ disabled?: unknown } | undefined} profile */
export function isEnabledProfile(profile) {
  return Boolean(profile && (profile.disabled === undefined || profile.disabled === false));
}
