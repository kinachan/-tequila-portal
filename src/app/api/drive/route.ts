import { memberRoute } from "../../../lib/firebase/scope.ts";
import type { DriveMockFile } from "../../../types/song.ts";

const files: DriveMockFile[] = [
  { id: "mock-audio", name: "リハーサル音源.mp3", mimeType: "audio/mpeg", webViewLink: "https://drive.google.com/open?id=mock-audio", kind: "audio" },
  { id: "mock-score", name: "ライブ用譜面.pdf", mimeType: "application/pdf", webViewLink: "https://drive.google.com/open?id=mock-score", kind: "score" },
  { id: "mock-lyrics", name: "歌詞サンプル", mimeType: "application/vnd.google-apps.document", webViewLink: "https://drive.google.com/open?id=mock-lyrics", kind: "lyrics" },
];

function get() {
  return Response.json({ files });
}

export const GET = memberRoute([], get);
