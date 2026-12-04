import { all, one, run, now, listRecords, getRecord, X } from "./db";
import { accessFor } from "./billing";
import { sendEmail, appUrl } from "./email";

interface W { partner1: string; partner2: string; date: string; rsvpDeadline: string }
interface P { id: string; vendorId: string; label: string; amount: number; due: string; paid: boolean }
interface V { id: string; name: string; status: string }
interface G { list: string; rsvp: string }

/** Data de hoje no fuso de Brasília (AAAA-MM-DD). */
const todayBR = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const days = (iso: string, today: string) => Math.round((Date.parse(iso + "T12:00:00Z") - Date.parse(today + "T12:00:00Z")) / 86400000);
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmt = (iso: string) => iso.split("-").reverse().join("/");
/** Marca o aviso como enviado; retorna false se já tinha sido. */
async function once(k: string) { const ex = await one("SELECT 1 AS x FROM notices WHERE k = ?", k); if (ex) return false; await run("INSERT INTO notices (k, t) VALUES (?, ?) ON CONFLICT DO NOTHING", k, now()); return true; }

export async function runReminders(origin: string) {
  const today = todayBR(); let emails = 0; const report: string[] = [];
  for (const { id } of await all<{ id: string }>("SELECT id FROM weddings")) {
    const w = await getRecord<W>(X, id, "wedding", "main"); if (!w) continue;
    if (days(w.date, today) < -1) continue; // casamento já passou
    const acc = await accessFor(id); if (acc.state === "blocked") continue;
    const items: string[] = [];
    const vendors = new Map((await listRecords<V>(X, id, "vendors")).map((v) => [v.id, v]));
    for (const p of await listRecords<P>(X, id, "payments")) {
      const v = vendors.get(p.vendorId); if (p.paid || !v || v.status === "descartado") continue;
      const dd = days(p.due, today); const who = `${v.name} · ${p.label}: ${brl(p.amount)}`;
      if (dd >= 0 && dd <= 3 && (await once(`pay:${id}:${p.id}:${p.due}:soon`))) items.push(dd === 0 ? `Vence hoje: ${who}` : `Vence em ${dd} dia(s) (${fmt(p.due)}): ${who}`);
      else if (dd === -1 && (await once(`pay:${id}:${p.id}:${p.due}:late`))) items.push(`Venceu ontem e não está marcado como pago: ${who}`);
    }
    if (acc.state === "trial" && acc.daysLeft <= 2 && (await once(`trial:${acc.scope}:${acc.daysLeft <= 0 ? 0 : 2}`))) items.push(acc.daysLeft <= 0 ? "O período grátis termina hoje. Assine para continuar editando e manter os links do convite e da lista de presentes no ar." : `O período grátis termina em ${acc.daysLeft} dia(s). Assine para não perder o acesso à edição.`);
    if (w.rsvpDeadline) { const dr = days(w.rsvpDeadline, today); const pend = (await listRecords<G>(X, id, "guests")).filter((g) => g.list === "A" && g.rsvp === "pendente").length;
      if (pend > 0 && dr === 7 && (await once(`rsvp:${id}:${w.rsvpDeadline}:7`))) items.push(`Faltam 7 dias para o prazo de confirmação (${fmt(w.rsvpDeadline)}) e ${pend} convidado(s) ainda não responderam.`); }
    if (!items.length) continue;
    const to = await all<{ email: string }>("SELECT u.email FROM weddings w JOIN users u ON u.id = w.owner_id WHERE w.id = ? UNION SELECT u.email FROM members m JOIN users u ON u.id = m.user_id WHERE m.wedding_id = ? AND m.role = 'editar'", id, id);
    const names = `${w.partner1} e ${w.partner2}`;
    const body = `Avisos do casamento de ${names}:<br><br>• ${items.join("<br>• ")}<br><br><span style="font-size:12px">Você recebe estes avisos porque planeja este casamento no Enlace.</span>`;
    for (const r of to) { if (await sendEmail(r.email, `Enlace: ${items.length} aviso(s) do casamento de ${names}`, "O que pede atenção hoje", body, { href: `${origin}/app`, label: "Abrir o Enlace" })) emails++; }
    report.push(`${id}: ${items.length} aviso(s) para ${to.length} pessoa(s)`);
  }
  return { today, emails, report };
}
export { appUrl };
