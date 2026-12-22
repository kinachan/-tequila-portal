import { AsyncLocalStorage } from "node:async_hooks";
import type { CollectionName, Collections, FirebaseAuthApi, FirebaseDocument, FirebaseIdentity, FirestoreApi } from "../../types/firebase.ts";
import { firebaseMode } from "./config.ts";
import { canAccessWorkspace } from "./membership.ts";
import { MockAuth, mockFirestore } from "./mock.ts";
import { seedFirestore } from "./seed.ts";

type Documents = Map<string, Collections[CollectionName]>;
type Scope = { collections: Map<CollectionName, Documents>; identity: FirebaseIdentity | null };
const scope = new AsyncLocalStorage<Scope>();

export function collection<N extends CollectionName>(name: N): Map<string, Collections[N]> {
  const documents = scope.getStore()?.collections.get(name);
  if (!documents) throw new Error(`Collection ${name} was not loaded for this request`);
  return documents as Map<string, Collections[N]>;
}

export function canActAs(memberId: string) {
  const identity = scope.getStore()?.identity;
  return identity?.mode === "mock" || (identity?.mode === "firebase" && identity.uid === memberId);
}

async function adapters() {
  if (firebaseMode() === "mock") return { auth: new MockAuth(), db: mockFirestore(seedFirestore) };
  const { AdminAuth, AdminFirestore } = await import("./admin.ts");
  return { auth: new AdminAuth(), db: new AdminFirestore() };
}

async function respond(
  db: FirestoreApi,
  names: CollectionName[],
  identity: FirebaseIdentity | null,
  operation: () => Promise<Response> | Response,
) {
  return db.runTransaction(async (transaction) => {
    if (identity?.mode === "firebase" && !await canAccessWorkspace(transaction, identity.uid)) {
      return Response.json({ error: "このアプリの利用が許可されていません。" }, { status: 403 });
    }
    const documents = new Map(await Promise.all(names.map(async (name) => {
      const loaded = await transaction.list(name);
      return [name, loaded.sort((a, b) => a.position - b.position)] as const;
    })));
    const collections = new Map<CollectionName, Documents>();
    for (const [name, stored] of documents) {
      collections.set(name, new Map(stored.map(({ id, value }) => [id, structuredClone(value)])));
    }
    const response = await scope.run({ collections, identity }, operation);
    if (!response.ok) return response;
    for (const [name, records] of collections) {
      const stored = documents.get(name) ?? [];
      const previous = new Map(stored.map((record) => [record.id, record]));
      let nextPosition = (stored.at(-1)?.position ?? -1) + 1;
      for (const [id, value] of records) {
        const old = previous.get(id);
        if (!old || JSON.stringify(old.value) !== JSON.stringify(value)) {
          const document: FirebaseDocument = { id, value, position: old?.position ?? nextPosition++ };
          transaction.set(name, document);
        }
        previous.delete(id);
      }
      for (const id of previous.keys()) transaction.delete(name, id);
    }
    return response;
  });
}

function failure(cause: unknown) {
  console.error("Firebase request failed", cause instanceof Error ? cause.name : "Unknown error");
  return Response.json({ error: "サーバーに接続できませんでした。もう一度お試しください。" }, { status: 503, headers: { "Cache-Control": "no-store" } });
}

export type AuthenticatedRequest = { auth: FirebaseAuthApi; db: FirestoreApi; identity: FirebaseIdentity };

type Handler<Args extends unknown[]> = (request: Request, ...args: Args) => Response | Promise<Response>;

async function bufferBody(request: Request, limit: number) {
  if (!request.body) return () => request.clone();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      void reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.length;
  }
  return () => new Request(request.url, { method: request.method, headers: request.headers, body, signal: request.signal });
}

function tooLarge() {
  return Response.json({ error: "リクエストのサイズが上限を超えています。" }, { status: 413 });
}

export function authenticatedRoute<Args extends unknown[]>(
  handler: Handler<[AuthenticatedRequest, ...Args]>,
  bodyLimit = { bytes: 1024 * 1024, error: tooLarge },
) {
  return async (request: Request, ...args: Args) => {
    try {
      const { auth, db } = await adapters();
      const identity = await auth.authenticate(request);
      if (!identity) return Response.json({ error: "ログインしてください。" }, { status: 401, headers: { "Cache-Control": "no-store" } });
      const replay = await bufferBody(request, bodyLimit.bytes);
      if (!replay) return bodyLimit.error();
      const response = await handler(replay(), { auth, db, identity }, ...args);
      response.headers.set("Cache-Control", "no-store");
      return response;
    } catch (cause) {
      return failure(cause);
    }
  };
}

export function memberRoute<Args extends unknown[]>(
  names: CollectionName[],
  handler: Handler<Args>,
  bodyLimit?: { bytes: number; error: () => Response },
) {
  const collections = Array.from(new Set<CollectionName>(["users", ...names]));
  return authenticatedRoute<Args>((request, { db, identity }, ...args) =>
    respond(db, collections, identity, () => handler(request, ...args)), bodyLimit);
}

export function publicRoute<Args extends unknown[]>(names: CollectionName[], handler: Handler<Args>) {
  return async (request: Request, ...args: Args) => {
    try {
      const { db } = await adapters();
      const replay = await bufferBody(request, 8 * 1024);
      if (!replay) return tooLarge();
      return await respond(db, names, null, () => handler(replay(), ...args));
    } catch (cause) {
      return failure(cause);
    }
  };
}
