import { authenticatedRoute, memberRoute } from "../../../lib/firebase/scope.ts";
import { listFormerMembers, listMembers, migrateMemberRetention, registerMember } from "../../../lib/members.ts";

function get() {
  migrateMemberRetention();
  return Response.json({ members: listMembers(), formerMembers: listFormerMembers() }, { headers: { "Cache-Control": "no-store" } });
}

export const GET = memberRoute(["memberHistory"], get);
export const POST = authenticatedRoute(registerMember);
