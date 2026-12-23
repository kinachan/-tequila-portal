import { collection, memberRoute } from "../../../../lib/firebase/scope.ts";
import { isObject } from "../../../../lib/api.ts";
import { normalizeMemberEmail } from "../../../../lib/firebase/membership.ts";
import { activeMembers, updateMember, validateMember } from "../../../../lib/members.ts";
import { memberDeletionAvailableAt } from "../../../../lib/member-retention.ts";
import { reconcileScheduleMembers } from "../../../../lib/schedule-data.ts";
import { reconcileTaskMembers } from "../../../../lib/task-data.ts";

async function patch(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const body: unknown = await request.json().catch(() => null);
  if (!isObject(body)) return Response.json({ error: "メンバー情報を確認してください。" }, { status: 400 });
  const { id } = await params;
  const member = collection("users").get(id);
  if (!member) return Response.json({ error: "メンバーが見つかりません。" }, { status: 404 });
  const result = validateMember({ ...member, ...body });
  if ("error" in result) return Response.json(result, { status: 400 });
  if (result.profile.email !== normalizeMemberEmail(member.email)) {
    return Response.json({ error: "ログイン用メールアドレスはメンバー編集から変更できません。" }, { status: 400 });
  }

  const activeBefore = activeMembers();
  const updated = updateMember(member, result.profile, result.disabled);
  if (Boolean(updated.disabled) !== Boolean(member.disabled)) reconcileTaskMembers();
  if (updated.disabled && !member.disabled) reconcileScheduleMembers(activeBefore);
  return Response.json({ member: updated });
}

async function remove(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const members = collection("users");
  const member = members.get(id);
  if (!member) return Response.json({ error: "メンバーが見つかりません。" }, { status: 404 });

  const availableAt = memberDeletionAvailableAt(member.disabledAt);
  if (!member.disabled || availableAt === null || Date.now() < availableAt) {
    return Response.json({ error: "無効化から6か月が経過したメンバーを削除できます。" }, { status: 409 });
  }
  collection("memberHistory").set(id, { uid: id, displayName: member.displayName });
  members.delete(id);
  return new Response(null, { status: 204 });
}

export const PATCH = memberRoute(["tasks", "schedules", "scheduleNotifications", "memberHistory"], patch);
export const DELETE = memberRoute(["memberHistory"], remove);
