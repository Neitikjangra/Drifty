import { timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/lib/db/supabase-server";
import type { Project } from "@/lib/db/types";
import { handleRouteError, jsonError, ok } from "@/lib/http";
import { isMigrated, migrateProject } from "@/lib/nexconn/migrate";

export const maxDuration = 300;

const PROJ_COLS = "id, created_at, workspace_id, client_name, approver_id, rounds_included, client_channel_id, internal_channel_id, archived, is_demo";

/**
 * POST /api/admin/migrate-rooms: after switching to a new Nexconn app key, recreates every
 * project's rooms there (see lib/nexconn/migrate.ts). Operator-only: needs
 * `Authorization: Bearer $CRON_SECRET`. Works in batches (`?limit=`, default 8); call again
 * until `remaining` is 0. Safe to re-run: finished projects are skipped.
 */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET?.trim().replace(/^"(.*)"$/, "$1");
  if (!secret) return jsonError(503, "Not configured.");
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (got.length !== want.length || !timingSafeEqual(got, want)) return jsonError(401, "Unauthorized.");
  const limit = Math.min(25, Math.max(1, Number(new URL(req.url).searchParams.get("limit")) || 8));
  try {
    // Active projects first, newest first, so real clients get their rooms back soonest.
    const { data, error } = await supabaseAdmin().from("projects").select(PROJ_COLS).order("archived").order("created_at", { ascending: false });
    if (error) throw new Error(`migrate list ${error.code ?? ""}`);
    const projects = (data ?? []) as Project[];
    const registered = new Set<string>();
    const done: { rooms: string; cards: number }[] = [];
    let failed = 0;
    let pending = 0;
    for (const p of projects) {
      if (await isMigrated(p.id)) continue;
      if (done.length + failed >= limit) {
        pending++;
        continue;
      }
      try {
        done.push(await migrateProject(p, registered));
      } catch (err) {
        failed++;
        pending++;
        console.warn(`[migrate-rooms] a project failed (${err instanceof Error ? err.message.slice(0, 80) : "error"})`);
      }
    }
    return ok({ migrated: done.length, cards: done.reduce((a, d) => a + d.cards, 0), failed, remaining: pending, total: projects.length });
  } catch (err) {
    return handleRouteError("admin/migrate-rooms", err);
  }
}
