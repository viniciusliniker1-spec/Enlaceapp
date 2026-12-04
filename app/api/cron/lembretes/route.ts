import { json, fail } from "@/lib/server/auth";
import { runReminders, appUrl } from "@/lib/server/reminders";
export const runtime = "nodejs"; export const dynamic = "force-dynamic"; export const maxDuration = 60;
/** Chamado pela Vercel Cron todo dia (vercel.json). Exige CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET; if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return fail("Não autorizado.", 401);
  return json(await runReminders(appUrl(req)));
}
