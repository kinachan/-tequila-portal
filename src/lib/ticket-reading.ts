export function normalizeTicketReading(value: string) {
  return value.normalize("NFKC")
    .replace(/[\s・]+/gu, "")
    .normalize("NFD")
    .replace(/[ァ-ヶヽヾ]/gu, (kana) => String.fromCharCode(kana.charCodeAt(0) - 0x60))
    .normalize("NFC");
}
