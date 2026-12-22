import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const requireFromFirebase = createRequire(import.meta.resolve("firebase-admin/auth"));
const commonJsImport = /^const jose = require\('jose'\);\r?\n/m;

// Vercel disables require(esm). Load jose inside jwks-rsa's asynchronous work.
function patchJoseImport(modulePath, loadSite, replacement) {
  const file = requireFromFirebase.resolve(modulePath);
  const source = readFileSync(file, "utf8");
  if (!commonJsImport.test(source)) return;

  if (!loadSite.test(source)) {
    throw new Error("Could not apply the jwks-rsa ESM compatibility fix to " + modulePath);
  }

  const patched = source.replace(commonJsImport, "").replace(loadSite, replacement);
  writeFileSync(file, patched);
}

patchJoseImport(
  "jwks-rsa/src/utils.js",
  /^(async function retrieveSigningKeys\(jwks\) \{)(\r?\n)/m,
  "$1$2  const jose = await import('jose');$2",
);

patchJoseImport(
  "jwks-rsa/src/integrations/passport.js",
  /return function (secretProvider\(req, rawJwtToken, cb\) \{)(\r?\n)(    let decoded;)(?:\r?\n)(    try \{)(?:\r?\n)/,
  "return async function $1$2$3$2$4$2      const jose = await import('jose');$2",
);
