import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { FirebaseAuthApi, FirestoreApi, type FirebaseDocument, type FirestoreTransaction } from "../../types/firebase.ts";
import { isEnabledProfile } from "./membership.ts";

function app() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error("FIREBASE_PROJECT_ID is required");
  const existing = getApps().find((item) => item.name === "tequila");
  if (existing) return existing;

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();
  if (Boolean(clientEmail) !== Boolean(privateKey)) throw new Error("Incomplete Firebase service account configuration");
  const credential = clientEmail && privateKey ? cert({ projectId, clientEmail, privateKey }) : applicationDefault();
  return initializeApp({ projectId, credential }, "tequila");
}

export class AdminAuth extends FirebaseAuthApi {
  async authenticate(request?: Request) {
    const token = request?.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    const identity = token && await this.verifyIdToken(token);
    return identity ? { mode: "firebase", uid: identity.uid } as const : null;
  }

  verifyIdToken(token: string) {
    const auth = getAuth(app());
    return this.verify(() => auth.verifyIdToken(token, true));
  }

  verifySessionCookie(cookie: string) {
    const auth = getAuth(app());
    return this.verify(() => auth.verifySessionCookie(cookie, true));
  }

  createSessionCookie(token: string, expiresIn: number) {
    return getAuth(app()).createSessionCookie(token, { expiresIn });
  }

  private async verify(operation: () => ReturnType<ReturnType<typeof getAuth>["verifyIdToken"]>) {
    try {
      return await operation();
    } catch (cause) {
      if (cause instanceof Error && cause.message.includes("Error fetching public keys")) throw cause;
      if (cause && typeof cause === "object" && "code" in cause &&
        ["auth/argument-error", "auth/id-token-expired", "auth/id-token-revoked", "auth/user-disabled", "auth/user-not-found", "auth/invalid-id-token",
          "auth/invalid-session-cookie", "auth/session-cookie-expired", "auth/session-cookie-revoked"].includes(String(cause.code))) return null;
      throw cause;
    }
  }
}

export class AdminFirestore extends FirestoreApi {
  runTransaction<T>(operation: (transaction: FirestoreTransaction) => Promise<T>): Promise<T> {
    const db = getFirestore(app());
    return db.runTransaction((transaction) => operation({
      async list(name) {
        const snapshot = await transaction.get(db.collection(name));
        return snapshot.docs.map((doc) => {
          const { _position, ...fields } = doc.data();
          if (name === "users") {
            fields.uid = doc.id;
            if ("purgeAfter" in fields) fields.purgeAfter = true;
          }
          const value = fields;
          return { id: doc.id, position: typeof _position === "number" ? _position : 0, value } as FirebaseDocument;
        });
      },
      async get(name, id) {
        return (await transaction.get(db.collection(name).doc(id))).exists;
      },
      async hasEnabledMember(id) {
        const profile = await transaction.get(db.collection("users").doc(id));
        return isEnabledProfile(profile.data());
      },
      set(name, { id, position, value }) {
        transaction.set(db.collection(name).doc(id), { ...value, _position: position });
      },
      delete(name, id) {
        transaction.delete(db.collection(name).doc(id));
      },
    }));
  }
}
