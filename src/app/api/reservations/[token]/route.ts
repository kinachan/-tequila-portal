import { randomBytes } from "node:crypto";
import { isObject } from "../../../../lib/api.ts";
import { configuredReservationOrigin, firebaseMode } from "../../../../lib/firebase/config.ts";
import { collection, publicRoute } from "../../../../lib/firebase/scope.ts";
import { requestSiteOrigin } from "../../../../lib/firebase/session.ts";
import { findLive } from "../../../../lib/live-data.ts";
import { writeTicket } from "../../../../lib/ticket-data.ts";

type Context = { params: Promise<{ token: string }> };
const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const names = ["reservationLinks", "lives", "schedules"] as const;

function closed() {
  return Response.json({ error: "この公演のオンライン受付は終了しました。バンドメンバーへご連絡ください。" }, { status: 410, headers });
}

function denied() {
  return Response.json({ error: "予約画面からアクセスしてください。フォームの期限が切れた場合は再読み込みしてください。" }, { status: 403, headers });
}

function reservationAccess(request: Request, token: string) {
  const site = requestSiteOrigin(request);
  const configured = configuredReservationOrigin();
  const origin = configured ?? site?.origin;
  const secure = origin?.startsWith("https://") ?? false;
  if (!configured && (firebaseMode() === "firebase" || process.env.TEQUILA_PUBLIC_ORIGIN?.trim())) {
    return Response.json({ error: "現在オンライン受付に接続できません。" }, { status: 503, headers });
  }
  const source = request.headers.get("Origin");
  if (!origin || site?.origin !== origin || request.headers.get("Sec-Fetch-Site") !== "same-origin" ||
      request.headers.get("X-Tequila-Reservation") !== "1" || ((source !== null || request.method === "POST") && source !== origin)) {
    return denied();
  }
  if (!tokenPattern.test(token)) return closed();
  return { secure, cookie: `${secure ? "__Host-" : ""}tequila-csrf-${token}` };
}

function reservationLive(token: string) {
  if (!tokenPattern.test(token)) return;
  const link = Array.from(collection("reservationLinks")).find(([, link]) => link.token === token);
  return link && findLive(link[0]);
}

const loadForm = publicRoute([...names], (_request, token: string, { secure, cookie }: { secure: boolean; cookie: string }) => {
  const live = reservationLive(token);
  if (!live) return closed();
  const csrfToken = randomBytes(32).toString("base64url");
  const { title, displayDate, venue, ticketPrice } = live;
  return Response.json({ live: { title, displayDate, venue, ticketPrice }, csrfToken }, {
    headers: { ...headers, "Set-Cookie": `${cookie}=${csrfToken}; Path=/; HttpOnly; SameSite=Strict; Max-Age=1800${secure ? "; Secure" : ""}` },
  });
});

export async function GET(request: Request, { params }: Context) {
  const { token } = await params;
  const access = reservationAccess(request, token);
  return access instanceof Response ? access : loadForm(request, token, access);
}

const saveReservation = publicRoute([...names, "tickets"], async (request, token: string) => {
  const live = reservationLive(token);
  if (!live) return closed();
  if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return Response.json({ error: "予約の形式を確認してください。" }, { status: 415, headers });
  }
  const body: unknown = await request.json().catch(() => null);
  if (!isObject(body) || Object.keys(body).some((key) => key !== "reading" && key !== "quantity") ||
      typeof body.quantity !== "number" || !Number.isInteger(body.quantity) || body.quantity < 1 || body.quantity > 10) {
    return Response.json({ error: "よみかたと枚数（1〜10枚）を入力してください。" }, { status: 400, headers });
  }
  const result = writeTicket(live.id, { reading: body.reading, quantity: body.quantity });
  if ("error" in result) return Response.json({ error: result.error }, { status: result.status, headers });
  return Response.json({ reservation: { reading: result.ticket.reading, quantity: result.ticket.quantity } }, { status: 201, headers });
});

export async function POST(request: Request, { params }: Context) {
  const { token } = await params;
  const access = reservationAccess(request, token);
  if (access instanceof Response) return access;

  const csrf = request.headers.get("X-CSRF-Token");
  const cookies = (request.headers.get("Cookie") ?? "").split(";").map((item) => item.trim()).filter((item) => item.startsWith(`${access.cookie}=`));
  if (!csrf || !tokenPattern.test(csrf) || cookies.length !== 1 || cookies[0] !== `${access.cookie}=${csrf}`) return denied();
  return saveReservation(request, token);
}
