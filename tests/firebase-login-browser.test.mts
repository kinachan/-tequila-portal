import assert from "node:assert/strict";
import test from "node:test";
import { googleLoginErrorMessage, isEmbeddedLoginBrowser } from "../src/lib/firebase/login-browser.ts";

const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const safari = iphone + " Version/18.3 Mobile/15E148 Safari/604.1";

test("iOSのアプリ内表示とAndroid WebViewを判定する", () => {
  for (const agent of [
    safari + " Line/15.2.0",
    iphone + " Mobile/15E148 Instagram 362.1.0",
    iphone + " Mobile/15E148",
    "Mozilla/5.0 (Linux; Android 14; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36",
  ]) {
    assert.equal(isEmbeddedLoginBrowser(agent), true, agent);
  }
});

test("Safari、ChromeとFirefoxの通常のログインを許可する", () => {
  for (const agent of [
    safari,
    iphone + " CriOS/132.0.0.0 Mobile/15E148 Safari/604.1",
    iphone + " FxiOS/136.0 Mobile/15E148",
    "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:135.0) Gecko/20100101 Firefox/135.0",
  ]) {
    assert.equal(isEmbeddedLoginBrowser(agent), false, agent);
  }
});

test("認証ポップアップとストレージの失敗にはブラウザーで再試行する案内を返す", () => {
  for (const code of ["auth/popup-blocked", "auth/web-storage-unsupported", "auth/operation-not-supported-in-this-environment", "auth/popup-closed-by-user"]) {
    assert.match(googleLoginErrorMessage({ code }), /SafariまたはChrome/);
  }
  assert.equal(googleLoginErrorMessage(new Error("private details")), "Google ログインに失敗しました。もう一度お試しください。");
});
