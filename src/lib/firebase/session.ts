import { AdminAuth, AdminFirestore } from "./admin.ts";
import { canAccessWorkspace } from "./membership.ts";

export const sessionCookieName = "tequila-member-session";
export const sessionDuration = 8 * 60 * 60;

export function firebaseWebConfig() {
  const { NEXT_PUBLIC_FIREBASE_API_KEY: apiKey, NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: authDomain, NEXT_PUBLIC_FIREBASE_PROJECT_ID: projectId, NEXT_PUBLIC_FIREBASE_APP_ID: appId } = process.env;
  if (apiKey && authDomain && projectId && appId && projectId === process.env.FIREBASE_PROJECT_ID) {
    return { apiKey, authDomain, projectId, appId };
  }
  return null;
}

export function isWorkspaceMember(uid: string) {
  return new AdminFirestore().runTransaction((transaction) => canAccessWorkspace(transaction, uid));
}

export async function memberSessionUid(cookie?: string) {
  if (!cookie) return null;
  const identity = await new AdminAuth().verifySessionCookie(cookie);
  return identity && await isWorkspaceMember(identity.uid) ? identity.uid : null;
}

export function requestSiteOrigin(request: Request) {
  const target = new URL(request.url);
  const host = request.headers.get("host") ?? target.host;
  const forwardedProtocol = request.headers.get("x-forwarded-proto");
  const protocol = process.env.VERCEL === "1" && forwardedProtocol === "https" ? "https:" : target.protocol;
  const site = URL.parse(`${protocol}//${host}`);
  return site && site.host === host && !site.username && !site.password && site.pathname === "/" ? site : null;
}

export function sessionRequestOrigin(request: Request) {
  const site = requestSiteOrigin(request);
  const fetchSite = request.headers.get("sec-fetch-site");
  return site && site.origin === request.headers.get("origin") && (!fetchSite || fetchSite === "same-origin") ? site : null;
}
