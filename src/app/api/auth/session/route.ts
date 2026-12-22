import { NextResponse } from "next/server";
import { AdminAuth } from "../../../../lib/firebase/admin.ts";
import { firebaseMode } from "../../../../lib/firebase/config.ts";
import { isWorkspaceMember, sessionCookieName, sessionDuration, sessionRequestOrigin } from "../../../../lib/firebase/session.ts";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };

function error(message: string, status: number) {
  return Response.json({ error: message }, { status, headers });
}

function setSession(value: string, maxAge: number, secure: boolean) {
  const response = new NextResponse(null, { status: 204, headers });
  response.cookies.set(sessionCookieName, value, { path: "/", httpOnly: true, secure, sameSite: "lax", maxAge });
  return response;
}

function clearRejectedSession(message: string, status: number, secure: boolean) {
  const response = NextResponse.json({ error: message }, { status, headers });
  response.cookies.set(sessionCookieName, "", { path: "/", httpOnly: true, secure, sameSite: "lax", maxAge: 0 });
  return response;
}

export async function POST(request: Request) {
  if (firebaseMode() !== "firebase") return error("ページが見つかりません。", 404);
  const origin = sessionRequestOrigin(request);
  if (!origin) return error("送信元を確認できません。", 403);
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return error("Google でログインしてください。", 401);

  try {
    const auth = new AdminAuth();
    const identity = await auth.verifyIdToken(token);
    if (!identity || !Number.isFinite(identity.auth_time) || Date.now() / 1000 - identity.auth_time > 300) {
      return error("Google でログインし直してください。", 401);
    }
    if (!await isWorkspaceMember(identity.uid)) {
      return error("このアカウントは有効なメンバーとして登録されていません。", 403);
    }
    const session = await auth.createSessionCookie(token, sessionDuration * 1000);
    return setSession(session, sessionDuration, origin.protocol === "https:");
  } catch (cause) {
    console.error("Firebase session creation failed", cause instanceof Error ? cause.name : "Unknown error");
    return error("ログインを確認できませんでした。もう一度お試しください。", 503);
  }
}

export async function DELETE(request: Request) {
  if (firebaseMode() !== "firebase") return error("ページが見つかりません。", 404);
  const origin = sessionRequestOrigin(request);
  if (!origin) return error("送信元を確認できません。", 403);
  const secure = origin.protocol === "https:";
  try {
    const identity = await new AdminAuth().authenticate(request);
    if (!identity) return clearRejectedSession("ログインしてください。", 401, secure);
    return setSession("", 0, secure);
  } catch {
    return clearRejectedSession("Firebase に接続できませんでした。", 503, secure);
  }
}
