const localPart = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
const domainLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** @param {unknown} value */
export function normalizeMemberEmail(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (!email || email.length > 254) return null;

  const [local, domain, extra] = email.split("@");
  if (!local || local.length > 64 || !localPart.test(local) || !domain || extra !== undefined) return null;

  const labels = domain.split(".");
  return labels.length >= 2 && labels.every((label) => domainLabel.test(label)) ? email : null;
}

/** @param {{ email?: unknown, disabled?: unknown } | undefined} profile */
export function isEnabledProfile(profile) {
  return Boolean(profile && normalizeMemberEmail(profile.email) && (profile.disabled === undefined || profile.disabled === false));
}
