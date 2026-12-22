import type { LiveInput } from "./live.ts";
import type { Schedule, ScheduleNotification } from "./schedule.ts";
import type { Song } from "./song.ts";
import type { MemberNameRecord, Task, TaskMember } from "./task.ts";
import type { Ticket } from "./ticket.ts";

export type Collections = {
  users: TaskMember & { purgeAfter?: unknown }; // Legacy TTL field, removed when the roster is loaded or edited.
  memberHistory: MemberNameRecord;
  tasks: Task;
  taskImports: { payload: string; count: number };
  schedules: Schedule;
  scheduleNotifications: Omit<ScheduleNotification, "read"> & { readBy: string[] };
  lives: LiveInput & { id: string };
  tickets: Ticket & { liveId: string };
  reservationLinks: { token: string };
  songs: Song;
};

export type CollectionName = keyof Collections;
export type FirebaseDocument = { id: string; value: Collections[CollectionName]; position: number };

export abstract class FirestoreTransaction {
  abstract list(collection: CollectionName): Promise<FirebaseDocument[]>;
  abstract get(collection: "memberAllowlist" | "memberHistory", id: string): Promise<boolean>;
  abstract allowMember(id: string): void;
  abstract hasEnabledMember(id: string): Promise<boolean>;
  abstract set(collection: CollectionName, document: FirebaseDocument): void;
  abstract delete(collection: CollectionName, id: string): void;
}

export abstract class FirestoreApi {
  abstract runTransaction<T>(operation: (transaction: FirestoreTransaction) => Promise<T>): Promise<T>;
}

export type FirebaseIdentity = { mode: "mock" } | { mode: "firebase"; uid: string };

export abstract class FirebaseAuthApi {
  abstract authenticate(request?: Request): Promise<FirebaseIdentity | null>;
  abstract findOrCreateUser(email: string, displayName: string): Promise<{ uid: string; disabled: boolean } | null>;
}
