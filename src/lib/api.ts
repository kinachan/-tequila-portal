export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function newRequestId() {
  return crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join("-");
}

let tokenProvider: (() => Promise<string>) | undefined;
let mockSession: { token: Promise<string>; refreshAt: number } | undefined;

export function setTokenProvider(provider: () => Promise<string>) {
  tokenProvider = provider;
  return () => { if (tokenProvider === provider) tokenProvider = undefined; };
}

async function mockToken() {
  if (!mockSession || Date.now() >= mockSession.refreshAt) {
    const token = fetch("/api/auth/mock", { method: "POST" }).then(async (response) => {
      if (!response.ok) throw new Error("モック環境に接続できませんでした。");
      return ((await response.json()) as { token: string }).token;
    });
    mockSession = { token, refreshAt: Date.now() + 14 * 60_000 };
    void token.catch(() => { if (mockSession?.token === token) mockSession = undefined; });
  }
  return mockSession.token;
}

export async function request(path: string, options?: RequestInit) {
  const headers = new Headers(options?.headers);
  const protectedPath = path.startsWith("/api/") && !path.startsWith("/api/reservations/");
  if (protectedPath) headers.set("Authorization", `Bearer ${await (tokenProvider ?? mockToken)()}`);
  let response = await fetch(path, { ...options, headers });
  if (response.status === 401 && protectedPath && !tokenProvider) {
    mockSession = undefined;
    headers.set("Authorization", `Bearer ${await mockToken()}`);
    response = await fetch(path, { ...options, headers });
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "通信に失敗しました。もう一度お試しください。");
  }
  return response;
}
