import { MockAuth } from "../src/lib/firebase/mock.ts";

const token = await new MockAuth().issueToken();

export function memberRequest(input: string | URL = "http://localhost", init?: RequestInit) {
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${token}`);
  return new Request(input, { ...init, headers });
}
