export function firebaseMode() {
  const deployed = process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV);
  const mode = process.env.TEQUILA_BACKEND ?? (deployed || process.env.NODE_ENV === "production" ? "firebase" : "mock");
  if (mode !== "mock" && mode !== "firebase") throw new Error("Invalid TEQUILA_BACKEND");
  const production = deployed || process.env.NODE_ENV === "production";
  if (production && mode !== "firebase") throw new Error("Firebase is required in production");
  if (production && (process.env.FIREBASE_AUTH_EMULATOR_HOST || process.env.FIRESTORE_EMULATOR_HOST)) {
    throw new Error("Firebase emulators are limited to local development");
  }
  return mode;
}

export function configuredReservationOrigin() {
  const value = process.env.TEQUILA_PUBLIC_ORIGIN?.trim();
  const url = value ? URL.parse(value) : null;
  if (!url || url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
  if (url.protocol === "https:" || (url.protocol === "http:" && firebaseMode() === "mock")) return url.origin;
  return null;
}
