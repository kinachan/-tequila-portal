import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { beforeUserCreated, beforeUserSignedIn } from "firebase-functions/v2/identity";
import { requireRegisteredMember } from "./auth-gate.mjs";

const app = initializeApp();

function checkMember(event) {
  return requireRegisteredMember(event.data, getFirestore(app));
}

export const blockUnregisteredSignUp = beforeUserCreated(checkMember);
export const allowRegisteredSignIn = beforeUserSignedIn(checkMember);
