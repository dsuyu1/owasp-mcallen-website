// PUT /api/groups/volunteers: join the volunteers (role + #volunteers channel).
// DELETE /api/groups/<group>: leave a group. The leads group is joined only by
// submitting the lead application, but members can leave it here.
import { discordFailure, signedInMember } from "../../_lib/guard.js";
import { joinGroup, leaveGroup } from "../../_lib/follow.js";
import { GROUPS, channelUrl, groupConfigured, isGroup } from "../../_lib/groups.js";
import { error, json } from "../../_lib/http.js";

async function change(request, env, group, join) {
  if (!isGroup(group)) return error(404, "unknown_group", "No such group.");
  if (join && !GROUPS[group].joinable) return error(403, "not_joinable", "Apply on the site to join this group.");
  const { res, user } = await signedInMember(request, env);
  if (res) return res;
  if (!groupConfigured(env, group)) return error(503, "group_unavailable", `${GROUPS[group].label} sign-up isn't set up yet.`);
  try {
    await (join ? joinGroup : leaveGroup)(env, user.id, group);
  } catch (e) {
    return discordFailure(e, join ? `join ${group}` : `leave ${group}`);
  }
  return json({ member: join, channelUrl: channelUrl(env, group) });
}

export const onRequestPut = ({ request, env, params }) => change(request, env, params.group, true);
export const onRequestDelete = ({ request, env, params }) => change(request, env, params.group, false);
