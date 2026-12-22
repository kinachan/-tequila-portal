export const SONG_LINK_KINDS = { audio: "音源", score: "譜面", lyrics: "歌詞" } as const;
export const MAX_SONG_LINKS = 30;
export type SongLinkKind = keyof typeof SONG_LINK_KINDS;

export type SongLink = { kind: SongLinkKind; label: string; url: string };
export type SongInput = {
  title: string;
  bpm: number | null;
  key: string;
  partNotes: Record<string, string>;
  links: SongLink[];
};
export type Song = SongInput & { id: string };
export type SongList = { songs: Song[]; parts: string[] };

export type DriveMockFile = { id: string; name: string; mimeType: string; webViewLink: string; kind: SongLinkKind };
