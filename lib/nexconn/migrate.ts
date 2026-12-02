import "server-only";
import { listDeliverables, setVersionCard } from "@/lib/db/deliverables";
import { supabaseAdmin } from "@/lib/db/supabase-server";
import type { Project } from "@/lib/db/types";
import { postDeliverableCard, setCardStatus } from "@/lib/deliverables/cards-server";
import { nexconnEnv } from "@/lib/env";
import { createGroupChannel, issueAccessToken, joinGroupChannel, sendGroupMessage } from "./api";
import { BOT_USER_ID } from "./ids";
import { ensureBot, roomIds } from "./rooms";

/**
 * Moving Drifty to a new Nexconn app (e.g. the old app key was blocked). Nexconn keeps users,
 * rooms and history per app, so for each project we: register its people in the new app,
 * recreate both rooms under the same channel ids (the database keeps pointing at them), and
 * re-post every sent deliverable's current card with its status. Chat history from the old app
 * can't be copied; projects, change lists, approvals and the ledger live in our database.
 */

const appKey = () => nexconnEnv().NEXT_PUBLIC_NEXCONN_APP_KEY;

interface Person {
  userId: string;
  nexconnId: string;
  name: string;
}

async function people(userIds: string[]): Promise<Person[]> {
  if (!userIds.length) return [];
  const { data, error } = await supabaseAdmin().from("profiles").select("user_id, nexconn_user_id, display_name").in("user_id", userIds);
  if (error) throw new Error(`migrate.people ${error.code ?? ""}`);
  return ((data ?? []) as { user_id: string; nexconn_user_id: string; display_name: string }[]).map((p) => ({ userId: p.user_id, nexconnId: p.nexconn_user_id, name: p.display_name }));
}

/** Creates the room, or (when it already exists in this app) makes sure the members are in it. */
async function ensureRoom(channelId: string, name: string, members: string[]): Promise<"created" | "existed"> {
  try {
    await createGroupChannel(channelId, name, BOT_USER_ID, members.slice(0, 30));
    if (members.length > 30) await joinGroupChannel(channelId, members.slice(30));
    return "created";
  } catch {
    await joinGroupChannel(channelId, members);
    return "existed";
  }
}

export async function isMigrated(projectId: string): Promise<boolean> {
  const { data } = await supabaseAdmin().from("room_migrations").select("project_id").eq("project_id", projectId).eq("app_key", appKey()).maybeSingle();
  return Boolean(data);
}

export async function migrateProject(project: Project, registered: Set<string>): Promise<{ rooms: string; cards: number }> {
  await ensureBot();
  const db = supabaseAdmin();
  const [{ data: mgrs }, { data: guests }, { data: team }] = await Promise.all([
    db.from("members").select("user_id").eq("workspace_id", project.workspace_id).in("role", ["owner", "am"]),
    db.from("project_guests").select("user_id").eq("project_id", project.id),
    db.from("project_members").select("user_id").eq("project_id", project.id),
  ]);
  const ids = (rows: { user_id: string }[] | null) => (rows ?? []).map((r) => r.user_id);
  const [managers, clients, creatives] = await Promise.all([people(ids(mgrs)), people(ids(guests)), people(ids(team))]);

  // Register everyone in the new app (issuing a token creates the user).
  for (const p of [...managers, ...clients, ...creatives]) {
    if (registered.has(p.nexconnId)) continue;
    await issueAccessToken(p.nexconnId, p.name);
    registered.add(p.nexconnId);
  }

  const rooms = roomIds(project.id);
  const clientMembers = [...managers, ...clients].map((p) => p.nexconnId);
  const internalMembers = [...new Set([...managers, ...creatives].map((p) => p.nexconnId))];
  const a = await ensureRoom(rooms.client, `${project.client_name} · client room`, clientMembers);
  const b = await ensureRoom(rooms.internal, `${project.client_name} · internal`, internalMembers);
  if (project.client_channel_id !== rooms.client || project.internal_channel_id !== rooms.internal) {
    await db.from("projects").update({ client_channel_id: rooms.client, internal_channel_id: rooms.internal }).eq("id", project.id);
  }
  const moved: Project = { ...project, client_channel_id: rooms.client, internal_channel_id: rooms.internal };

  if (a === "created") {
    await sendGroupMessage({
      fromUserId: BOT_USER_ID,
      channelId: rooms.client,
      messageType: "RC:TxtMsg",
      content: { content: `Welcome back to the ${project.client_name} room. Drafts are below; share feedback here as text or voice notes.` },
    });
  }
  if (b === "created") {
    await sendGroupMessage({
      fromUserId: BOT_USER_ID,
      channelId: rooms.internal,
      messageType: "RC:TxtMsg",
      content: { content: `Internal room for ${project.client_name}. Clients can't see this room. Earlier chat history isn't carried over; change lists, approvals and the ledger are kept.` },
    });
  }

  // Re-post the current card of every deliverable the client has seen (held drafts stay held).
  let cards = 0;
  if (a === "created") {
    const nameOf = new Map(clients.map((c) => [c.userId, c.name]));
    for (const d of await listDeliverables(project.id)) {
      if (d.status === "draft") continue;
      const v = d.versions.find((x) => x.number === d.current_version);
      if (!v) continue;
      const msgId = await postDeliverableCard(moved, d, v);
      await setVersionCard(v.id, msgId);
      cards++;
      const posted = { ...v, card_message_id: msgId };
      if (d.status === "approved") {
        const appr = d.approvals.find((x) => x.version_id === v.id) ?? d.approvals[0];
        await setCardStatus(moved, posted, "approved", (appr && nameOf.get(appr.approver_id)) || "Approver").catch(() => {});
      } else if (d.status === "changes_requested") {
        await setCardStatus(moved, posted, "changes_requested", "Client").catch(() => {});
      }
    }
  }

  await db.from("room_migrations").upsert({ project_id: project.id, app_key: appKey() }, { onConflict: "project_id,app_key" });
  return { rooms: `${a}/${b}`, cards };
}
