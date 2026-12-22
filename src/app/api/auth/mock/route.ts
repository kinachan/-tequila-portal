import { firebaseMode } from "../../../../lib/firebase/config.ts";
import { MockAuth, mockSessionCookie, mockSessionDuration } from "../../../../lib/firebase/mock.ts";
import { sessionRequestOrigin } from "../../../../lib/firebase/session.ts";

export async function POST(request: Request) {
  const origin = sessionRequestOrigin(request);
  const local = origin && ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
  if (firebaseMode() !== "mock" || !local) {
    return Response.json({ error: "ページが見つかりません。" }, { status: 404 });
  }
  const token = await new MockAuth().issueToken();
  return Response.json({ token }, {
    headers: {
      "Cache-Control": "no-store",
      "Set-Cookie": `${mockSessionCookie}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${mockSessionDuration}${origin.protocol === "https:" ? "; Secure" : ""}`,
    },
  });
}
