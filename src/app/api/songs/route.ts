import { memberRoute } from "../../../lib/firebase/scope.ts";
import { listSongs, saveSong, validateSong } from "../../../lib/song-data.ts";

function get() {
  return Response.json(listSongs(), { headers: { "Cache-Control": "no-store" } });
}

async function post(request: Request) {
  const result = validateSong(await request.json().catch(() => null));
  if ("error" in result) return Response.json(result, { status: 400 });
  return Response.json({ song: saveSong(result.data) }, { status: 201 });
}

export const GET = memberRoute(["songs"], get);
export const POST = memberRoute(["songs"], post);
