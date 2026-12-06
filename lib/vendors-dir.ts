export const UFS = ["AC","AL","AM","AP","BA","CE","DF","ES","GO","MA","MG","MS","MT","PA","PB","PE","PI","PR","RJ","RN","RO","RR","RS","SC","SE","SP","TO"];
export const DIR_CATS = ["Espaço da festa", "Buffet e bebidas", "Fotografia e vídeo", "Música", "Decoração e flores", "Bolo e doces", "Assessoria", "Trajes e beleza", "Convites e papelaria", "Transporte"];
export interface DirItem { n: string; c: string[]; b: string; t: string; w: boolean; a: string; j: string }
export interface DirCity { cidade: string; uf: string; mes: string; itens: DirItem[] }
export const slugCity = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** "Curitiba, PR", "Curitiba/PR", "Curitiba - PR" → { city, uf } */
export function parseCity(s: string): { city: string; uf: string } {
  const m = s.trim().match(/^(.*?)[\s,/-]+([A-Za-z]{2})$/); if (m && UFS.includes(m[2].toUpperCase())) return { city: m[1].trim(), uf: m[2].toUpperCase() };
  return { city: s.trim(), uf: "" };
}
export const fmtCnpj = (j: string) => j.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
export const waLink = (t: string) => `https://wa.me/55${t.replace(/\D/g, "")}`;
export const telLink = (t: string) => `tel:+55${t.replace(/\D/g, "")}`;

/** "@loja", "instagram.com/loja/" ou link completo → https://www.instagram.com/loja/ (ou "" se inválido). */
export function igUrl(v?: string): string {
  const s = (v ?? "").trim(); if (!s) return "";
  const m = s.match(/instagram\.com\/([A-Za-z0-9._]+)/i) ?? s.match(/^@?([A-Za-z0-9._]{2,30})$/); return m ? `https://www.instagram.com/${m[1].replace(/\/$/, "")}/` : "";
}
export function siteUrl(v?: string): string {
  const s = (v ?? "").trim(); if (!s || /\s/.test(s)) return ""; const u = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try { const x = new URL(u); return x.hostname.includes(".") ? x.toString() : ""; } catch { return ""; }
}
/** Busca no Google já restrita ao Instagram / ao site oficial (não é link direto: a base da Receita não traz redes sociais). */
export const igSearch = (nome: string, cidade: string) => `https://www.google.com/search?q=${encodeURIComponent(`"${nome}" ${cidade} site:instagram.com`)}`;
export const siteSearch = (nome: string, cidade: string) => `https://www.google.com/search?q=${encodeURIComponent(`"${nome}" ${cidade} site oficial`)}`;
