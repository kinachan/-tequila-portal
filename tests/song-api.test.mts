import { memberRequest } from "./member-request.mts";
import assert from "node:assert/strict";
import test from "node:test";
import { GET as drive } from "../src/app/api/drive/route.ts";
import { GET, POST } from "../src/app/api/songs/route.ts";
import { DELETE, PUT } from "../src/app/api/songs/[id]/route.ts";
import type { DriveMockFile, Song, SongList } from "../src/types/song.ts";

function write(method: string, body: unknown) {
  return memberRequest("http://localhost/api/songs", { method, body: JSON.stringify(body) });
}

test("楽曲のメタデータ、パート別メモ、3種類の共有リンクを登録・編集・削除できる", async () => {
  const input = {
    title: "  新しい練習曲  ", bpm: 123.5, key: "F# minor",
    partNotes: { Vo: "キーを確認\nコーラスを合わせる", Gt: "間奏は8小節", Dr: "  " },
    links: [
      { kind: "audio", label: "参考音源", url: "https://drive.google.com/file/d/sample-audio/view?usp=sharing" },
      { kind: "score", label: "譜面", url: "https://drive.google.com/file/d/sample-score/view" },
      { kind: "lyrics", label: "", url: "https://docs.google.com/document/d/sample-lyrics/edit" },
    ],
  };
  const created = await POST(write("POST", input));
  assert.equal(created.status, 201);
  const { song } = (await created.json()) as { song: Song };
  assert.equal(song.title, "新しい練習曲");
  assert.equal(song.bpm, 123.5);
  assert.equal(song.key, input.key);
  assert.deepEqual(song.partNotes, { Vo: input.partNotes.Vo, Gt: input.partNotes.Gt });
  assert.deepEqual(song.links, [input.links[0], input.links[1], { ...input.links[2], label: "歌詞" }]);

  const list = async () => (await (await GET(memberRequest())).json()) as SongList;
  assert.ok((await list()).parts.includes("Vo"));
  assert.deepEqual((await list()).songs.find(({ id }) => id === song.id), song);

  const context = { params: Promise.resolve({ id: song.id }) };
  const changed = await PUT(write("PUT", { ...song, key: "A minor", links: song.links.slice(1), partNotes: { Ba: "頭で入る" } }), context);
  assert.equal(changed.status, 200);
  assert.deepEqual((await changed.json()).song, { ...song, key: "A minor", links: song.links.slice(1), partNotes: { Ba: "頭で入る" } });
  assert.equal((await DELETE(memberRequest("http://localhost/api/songs", { method: "DELETE" }), context)).status, 204);
  assert.ok(!(await list()).songs.some(({ id }) => id === song.id));
});

test("不正なBPM、パート、共有リンクを受け付けず既存楽曲を変更しない", async () => {
  const created = await POST(write("POST", { title: "確認用楽曲" }));
  const { song } = (await created.json()) as { song: Song };
  const context = { params: Promise.resolve({ id: song.id }) };
  for (const change of [
    { bpm: 0 }, { bpm: "120" }, { partNotes: { unfamiliar: "メモ" } },
    ...["http://drive.google.com/open?id=mock-audio", "https://example.com/song", "https://drive.google.com.example.net/song"].map((url) => ({ links: [{ kind: "audio", label: "音源", url }] })),
  ]) assert.equal((await PUT(write("PUT", { ...song, ...change }), context)).status, 400);
  assert.deepEqual(((await (await GET(memberRequest())).json()) as SongList).songs.find(({ id }) => id === song.id), song);
});

test("サーバーのDriveモックから音源、譜面、歌詞の共有リンクを登録できる", async () => {
  const response = await drive(memberRequest());
  assert.equal(response.status, 200);
  const { files } = (await response.json()) as { files: DriveMockFile[] };
  assert.deepEqual(files.map(({ kind }) => kind).sort(), ["audio", "lyrics", "score"]);
  const links = files.map(({ name, kind, webViewLink }) => ({ label: name, kind, url: webViewLink }));
  const created = await POST(write("POST", { title: "Driveのサンプル", links }));
  assert.equal(created.status, 201);
  assert.deepEqual((await created.json()).song.links, links);
});
