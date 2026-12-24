const embeddedApp = /\b(?:Line|Instagram|FBAN|FBAV|MicroMessenger|TikTok)\b|;\s*wv\)/i;
const iosDevice = /\b(?:iPhone|iPad|iPod)\b/;
const iosBrowser = /\b(?:Safari|CriOS|FxiOS|EdgiOS|OPiOS)\//;

export function isEmbeddedLoginBrowser(userAgent: string) {
  return embeddedApp.test(userAgent)
    || (iosDevice.test(userAgent) && userAgent.includes("AppleWebKit/") && !iosBrowser.test(userAgent));
}

export function googleLoginErrorMessage(cause: unknown) {
  const code = cause && typeof cause === "object" && "code" in cause ? cause.code : null;
  switch (code) {
    case "auth/popup-blocked":
      return "ログイン用のポップアップがブロックされました。ポップアップを許可するか、SafariまたはChromeでログインページを開いてください。";
    case "auth/web-storage-unsupported":
    case "auth/operation-not-supported-in-this-environment":
      return "このブラウザーではログインに必要な情報を保存できません。SafariまたはChromeでログインページを開いてください。";
    case "auth/popup-closed-by-user":
      return "ログイン画面が閉じられました。アプリ内で開いている場合は、SafariまたはChromeでお試しください。";
    default:
      return "Google ログインに失敗しました。もう一度お試しください。";
  }
}
