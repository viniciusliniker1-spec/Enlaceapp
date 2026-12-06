"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Phone, MessageCircle, Star, Plus, Check, Search, Loader2, MapPin, Globe } from "lucide-react";
import { Instagram } from "@/components/brand-icons";
import { useData } from "@/lib/store";
import { PageHeader, Badge, Empty } from "@/components/ui";
import { cn, uid } from "@/lib/utils";
import { UFS, DIR_CATS, slugCity, parseCity, fmtCnpj, waLink, telLink, igSearch, siteSearch, igUrl, siteUrl, type DirCity, type DirItem } from "@/lib/vendors-dir";

interface Place { name: string; address: string; phone: string; rating: number; mapsUrl: string; website: string }
const PAGE = 30;
export default function Encontrar() {
  const { d, update } = useData(); const init = parseCity(d.wedding.city || "");
  const [uf, setUf] = useState(init.uf || "SP"); const [city, setCity] = useState(init.city); const [cat, setCat] = useState(DIR_CATS[0]); const [q, setQ] = useState("");
  const [cities, setCities] = useState<[string, string, number][]>([]); const [data, setData] = useState<DirCity | null>(null); const [status, setStatus] = useState<"idle" | "loading" | "none" | "ok">("idle"); const [limit, setLimit] = useState(PAGE);
  const [places, setPlaces] = useState<Place[] | null>(null); const [gcfg, setGcfg] = useState(true); const [gBusy, setGBusy] = useState(false); const [gErr, setGErr] = useState("");
  useEffect(() => { fetch(`/fornecedores/${uf}/index.json`).then((r) => (r.ok ? r.json() : [])).then(setCities).catch(() => setCities([])); }, [uf]);
  useEffect(() => {
    if (!city.trim()) { setData(null); setStatus("idle"); return; } const t = setTimeout(() => { setStatus("loading");
      fetch(`/fornecedores/${uf}/${slugCity(city)}.json`).then((r) => (r.ok ? r.json() : null)).then((j: DirCity | null) => { setData(j); setStatus(j ? "ok" : "none"); setLimit(PAGE); }).catch(() => setStatus("none")); }, 300);
    return () => clearTimeout(t);
  }, [uf, city]);
  const list = useMemo(() => { const s = q.trim().toLowerCase(); return (data?.itens ?? []).filter((i) => i.c.includes(cat) && (!s || (i.n + " " + i.b).toLowerCase().includes(s))); }, [data, cat, q]);
  const counts = useMemo(() => Object.fromEntries(DIR_CATS.map((c) => [c, (data?.itens ?? []).filter((i) => i.c.includes(c)).length])), [data]);
  const added = (name: string) => d.vendors.some((v) => v.name.toLowerCase() === name.toLowerCase());
  const add = (i: DirItem) => update((x) => x.vendors.push({ id: uid(), name: i.n, category: cat === "Assessoria" ? "Assessoria" : cat, contact: "", phone: i.t, status: "cotacao", value: 0, notes: `${i.b ? i.b + ", " : ""}${data?.cidade}/${data?.uf} · CNPJ ${fmtCnpj(i.j)}`, docs: [] }));
  const gq = `${cat.split(" e ")[0]} para casamento ${city} ${uf}`;
  const google = async () => { setGBusy(true); setGErr(""); try { const r = await fetch(`/api/vendors/search?q=${encodeURIComponent(gq)}`); const j = await r.json(); if (!r.ok) throw new Error(j.error); setGcfg(j.configured); setPlaces(j.places); } catch (e) { setGErr((e as Error).message); } setGBusy(false); };
  useEffect(() => { setPlaces(null); }, [cat, city, uf]);
  return (
    <div>
      <Link href="/app/fornecedores" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-sage"><ArrowLeft size={14} />Meus fornecedores</Link>
      <PageHeader title="Encontrar fornecedores" sub="Empresas ativas da sua cidade, com telefone. Escolha a categoria, ligue ou chame no WhatsApp e adicione à sua lista para cotar." />
      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-[110px_1fr_1fr]">
        <label className="space-y-1"><span className="label">Estado</span><select className="input" value={uf} onChange={(e) => { setUf(e.target.value); setCity(""); }}>{UFS.map((u) => <option key={u}>{u}</option>)}</select></label>
        <label className="space-y-1"><span className="label">Cidade</span><input className="input" list="cidades" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Digite a cidade" /><datalist id="cidades">{cities.map(([s, n]) => <option key={s} value={n} />)}</datalist></label>
        <label className="space-y-1"><span className="label">Buscar por nome ou bairro</span><div className="relative"><Search size={14} className="absolute left-3 top-3 text-muted" /><input className="input pl-8" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex.: centro, jardim…" /></div></label>
      </div>
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">{DIR_CATS.map((c) => <button key={c} onClick={() => { setCat(c); setLimit(PAGE); }} className={cn("btn btn-sm shrink-0", cat === c ? "btn-primary" : "btn-ghost")}>{c}{data && <span className="opacity-60">{counts[c]}</span>}</button>)}</div>
      {status === "idle" && <Empty>Digite a cidade do casamento para ver os fornecedores.</Empty>}
      {status === "loading" && <p className="flex items-center gap-2 text-sm text-muted"><Loader2 size={14} className="animate-spin" />Carregando…</p>}
      {status === "none" && <Empty>Não encontramos fornecedores cadastrados em "{city}/{uf}". Confira o nome da cidade (use a lista de sugestões) ou busque no Google abaixo.</Empty>}
      {status === "ok" && data && (<>
        <p className="mb-3 text-xs text-muted">{list.length} em {cat} · {data.cidade}/{data.uf}. Ordenados pelos mais antigos no mercado.</p>
        {list.length === 0 ? <Empty>Nenhuma empresa nessa categoria aqui. Tente outra categoria ou a busca no Google abaixo.</Empty> : (
          <div className="grid gap-3 md:grid-cols-2">{list.slice(0, limit).map((i) => (
            <article key={i.j} className="card flex flex-col gap-2 p-4">
              <div className="flex items-start justify-between gap-2"><h3 className="font-sans text-base font-semibold tracking-tight">{i.n}</h3>{i.a && <Badge>desde {i.a}</Badge>}</div>
              <p className="flex items-center gap-1 text-xs text-muted"><MapPin size={12} />{i.b ? `${i.b} · ` : ""}{data.cidade}</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {i.w && <a className="btn btn-primary btn-sm" href={waLink(i.t)} target="_blank" rel="noreferrer"><MessageCircle size={13} />WhatsApp</a>}
                <a className="btn btn-ghost btn-sm" href={telLink(i.t)}><Phone size={13} />{i.t}</a>
                <a className="btn btn-ghost btn-sm" href={igSearch(i.n, data.cidade)} target="_blank" rel="noreferrer" title="Busca o perfil do fornecedor no Instagram"><Instagram size={13} />Instagram</a>
                <a className="btn btn-ghost btn-sm" href={siteSearch(i.n, data.cidade)} target="_blank" rel="noreferrer" title="Busca o site oficial do fornecedor"><Globe size={13} />Site</a>
                <a className="btn btn-ghost btn-sm" href={`https://www.google.com/maps/search/${encodeURIComponent(`${i.n} ${data.cidade} ${data.uf}`)}`} target="_blank" rel="noreferrer"><Star size={13} />Avaliações</a>
                <button className="btn btn-ghost btn-sm ml-auto" disabled={added(i.n)} onClick={() => add(i)}>{added(i.n) ? <><Check size={13} />Na lista</> : <><Plus size={13} />Adicionar</>}</button>
              </div>
            </article>))}</div>)}
        {list.length > limit && <button className="btn btn-ghost mx-auto mt-4 flex" onClick={() => setLimit(limit + PAGE)}>Ver mais</button>}
        <p className="mt-4 text-xs text-muted">Fonte: Cadastro Nacional da Pessoa Jurídica (Receita Federal), base de {data.mes}. Os botões Instagram e Site abrem uma busca no Google; ao achar, cole o endereço na ficha do fornecedor. Empresas ativas com atividade ligada a {cat.toLowerCase()}. Não é uma indicação do Enlace: veja as avaliações antes de contratar.</p>
      </>)}
      <section className="card mt-6 space-y-3 p-5">
        <h2 className="text-lg font-semibold">Com avaliações do Google</h2>
        <div className="flex flex-wrap gap-2"><button className="btn btn-primary btn-sm" disabled={gBusy || !city.trim()} onClick={google}>{gBusy ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}Buscar no Google</button><a className="btn btn-ghost btn-sm" href={`https://www.google.com/maps/search/${encodeURIComponent(gq)}`} target="_blank" rel="noreferrer"><MapPin size={14} />Abrir no Google Maps</a></div>
        {!gcfg && <p className="text-xs text-muted">A busca do Google dentro do app ainda não foi ativada (chave GOOGLE_PLACES_KEY). Use "Abrir no Google Maps".</p>}
        {gErr && <p role="alert" className="text-sm text-terra">{gErr}</p>}
        {places && places.length > 0 && <div className="divide-y divide-line">{places.map((p) => <div key={p.name + p.address} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"><div className="min-w-0"><div className="font-semibold">{p.name} {p.rating > 0 && <span className="text-xs text-gold">★ {p.rating}</span>}</div><div className="truncate text-xs text-muted">{p.address}{p.phone && ` · ${p.phone}`}</div></div>{siteUrl(p.website) && !igUrl(p.website.includes("instagram.com") ? p.website : "") && <a className="btn btn-ghost btn-sm" href={siteUrl(p.website)} target="_blank" rel="noreferrer"><Globe size={13} />Site</a>}{p.website.includes("instagram.com") && <a className="btn btn-ghost btn-sm" href={igUrl(p.website)} target="_blank" rel="noreferrer"><Instagram size={13} />Instagram</a>}<button className="btn btn-ghost btn-sm" disabled={added(p.name)} onClick={() => update((x) => x.vendors.push({ id: uid(), name: p.name, category: cat, contact: "", phone: p.phone, status: "cotacao", value: 0, notes: p.address, docs: [], site: p.website.includes("instagram.com") ? "" : p.website, instagram: p.website.includes("instagram.com") ? igUrl(p.website) : "" }))}>{added(p.name) ? "Na lista" : "Adicionar"}</button></div>)}</div>}
        {places && places.length === 0 && gcfg && <p className="text-sm text-muted">Nada encontrado no Google.</p>}
      </section>
    </div>
  );
}
