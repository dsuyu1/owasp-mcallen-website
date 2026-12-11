// Discord groups members can join from the site. Each group is a role that can
// see one channel. Either point the group at an existing role (roleEnv), or give
// the channel (channelEnv) and the bot creates the role and lets it see the channel.
export const GROUPS = {
  volunteers: {
    label: "Volunteers",
    roleName: "Volunteer",
    roleEnv: "DISCORD_VOLUNTEER_ROLE_ID",
    channelEnv: "DISCORD_VOLUNTEERS_CHANNEL_ID",
    joinable: true, // members can join and leave with one click
  },
  leads: {
    label: "Chapter leads",
    roleName: "Lead Applicant",
    roleEnv: "DISCORD_LEAD_APPLICANT_ROLE_ID",
    channelEnv: "DISCORD_LEADS_CHANNEL_ID",
    joinable: false, // joined by submitting the lead application
  },
};

export const isGroup = (name) => typeof name === "string" && Object.hasOwn(GROUPS, name);

// A group works once it has a role to hand out, or a channel to make one for.
export const groupConfigured = (env, name) => Boolean(env[GROUPS[name].roleEnv] || env[GROUPS[name].channelEnv]);

// Link that opens the group's channel in Discord, when the channel is known.
export function channelUrl(env, name) {
  const channel = env[GROUPS[name].channelEnv];
  return channel ? `https://discord.com/channels/${env.DISCORD_GUILD_ID}/${channel}` : null;
}
