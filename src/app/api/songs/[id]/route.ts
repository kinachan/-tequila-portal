import { memberRoute } from "../../../../lib/firebase/scope.ts";
import { deleteSong, saveSong, validateSong } from "../../../../lib/song-data.ts";

type Context = { params: Promise<{ id: string }> };

async function put(request: Request, { params }: Context) {
  const result = validateSong(await request.json().catch(() => null));
  if ("error" in result) return Response.json(result, { status: 400 });
  const { id } = await params;
  const song = saveSong(result.data, id);
  return song ? Response.json({ song }) : Response.json({ error: "楽曲が見つかりません。" }, { status: 404 });
}

async function remove(_request: Request, { params }: Context) {
  const { id } = await params;
  return deleteSong(id) ? new Response(null, { status: 204 }) : Response.json({ error: "楽曲が見つかりません。" }, { status: 404 });
}

export const PUT = memberRoute(["songs"], put);
export const DELETE = memberRoute(["songs"], remove);
