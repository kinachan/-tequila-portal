import { memberRoute } from "../../../lib/firebase/scope.ts";
import { createMember, listFormerMembers, listMembers, migrateMemberRetention, validateMember } from "../../../lib/members.ts";

function get() {
  migrateMemberRetention();
  return Response.json({ members: listMembers(), formerMembers: listFormerMembers() }, { headers: { "Cache-Control": "no-store" } });
}

async function post(request: Request) {
  const result = validateMember(await request.json().catch(() => null));
  if ("error" in result) return Response.json(result, { status: 400 });
  return Response.json({ member: createMember(result.profile) }, { status: 201 });
}

export const GET = memberRoute(["memberHistory"], get);
export const POST = memberRoute([], post);
