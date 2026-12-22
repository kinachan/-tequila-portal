import { randomBytes, randomUUID } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { FirebaseAuthApi, FirestoreApi, type CollectionName, type FirebaseDocument, type FirestoreTransaction } from "../../types/firebase.ts";
import { isEnabledProfile } from "./membership.ts";
import type { TaskMember } from "../../types/task.ts";

const server = globalThis as typeof globalThis & {
  tequilaMockKey?: Uint8Array;
  tequilaMockFirestore?: MockFirestore;
  tequilaMockAuthUsers?: Map<string, string>;
};
const secret = (server.tequilaMockKey ??= randomBytes(32));
const issuer = "tequila-local-preview";
export const mockSessionCookie = "tequila-mock-session";
export const mockSessionDuration = 15 * 60;

export class MockAuth extends FirebaseAuthApi {
  async findOrCreateUser(email: string) {
    const users = (server.tequilaMockAuthUsers ??= new Map());
    const uid = users.get(email) ?? randomUUID();
    users.set(email, uid);
    return { uid, disabled: false };
  }

  issueToken() {
    return new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setIssuer(issuer)
      .setAudience(issuer).setSubject("preview").setIssuedAt().setExpirationTime(mockSessionDuration + Math.floor(Date.now() / 1000)).sign(secret);
  }

  async authenticate(request?: Request) {
    const token = request?.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    return token && await this.verify(token) ? { mode: "mock" } as const : null;
  }

  async verify(token: string) {
    try {
      await jwtVerify(token, secret, { algorithms: ["HS256"], issuer, audience: issuer, subject: "preview", requiredClaims: ["exp"] });
      return true;
    } catch {
      return false;
    }
  }
}

type Database = Partial<Record<CollectionName, Map<string, FirebaseDocument>>>;

export class MockFirestore extends FirestoreApi {
  private documents: Database;
  private allowlist = new Set<string>();
  private pending = Promise.resolve();

  constructor(seed: Database = {}) {
    super();
    this.documents = structuredClone(seed);
  }

  runTransaction<T>(operation: (transaction: FirestoreTransaction) => Promise<T>): Promise<T> {
    const result = this.pending.then(async () => {
      const next = structuredClone(this.documents);
      const allowlist = new Set(this.allowlist);
      const transaction: FirestoreTransaction = {
        list: async (name) => Array.from(next[name]?.values() ?? [], (record) => structuredClone(record)),
        get: async (name, id) => name === "memberAllowlist" ? allowlist.has(id) : next.memberHistory?.has(id) ?? false,
        allowMember: (id) => { allowlist.add(id); },
        hasEnabledMember: async (id) => isEnabledProfile(next.users?.get(id)?.value as TaskMember | undefined),
        set: (name, document) => { (next[name] ??= new Map()).set(document.id, structuredClone(document)); },
        delete: (name, id) => { next[name]?.delete(id); },
      };
      const response = await operation(transaction);
      this.documents = next;
      this.allowlist = allowlist;
      return response;
    });
    this.pending = result.then(() => {}, () => {});
    return result;
  }
}

export function mockFirestore(seed: () => Database) {
  return (server.tequilaMockFirestore ??= new MockFirestore(seed()));
}
