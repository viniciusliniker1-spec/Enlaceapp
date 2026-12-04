#!/usr/bin/env python3
"""Gera a base de fornecedores do Enlace a partir dos Dados Abertos do CNPJ (Receita Federal).

Uso (tudo de uma vez):       python3 scripts/fornecedores_rf.py
Em partes (paralelo):        python3 scripts/fornecedores_rf.py extrair AAAA-MM Estabelecimentos3.zip ...
                             python3 scripts/fornecedores_rf.py montar AAAA-MM
Saída: public/fornecedores/<UF>/<cidade>.json e índices (empresas ATIVAS, com nome fantasia e telefone)

Privacidade: guardamos só dados de negócio (nome fantasia, atividade, bairro, cidade, UF,
telefone comercial, CNPJ e ano de abertura). Não guardamos razão social (que no MEI traz
nome e CPF da pessoa), endereço completo nem e-mail.
"""
import csv, io, json, os, re, subprocess, sys, tempfile, unicodedata, zipfile
from collections import defaultdict

TOKEN = "gn672Ad4CF8N6TK"  # token público do compartilhamento da Receita (pode mudar)
BASE = "https://arquivos.receitafederal.gov.br/public.php/webdav/Dados/Cadastros/CNPJ"
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "fornecedores")

# (categoria do Enlace, CNAEs, regex obrigatória no nome ou None, vale CNAE secundário?)
# Regra de ouro: CNAE secundário só vale se o NOME também combinar (secundário sozinho é ruído).
R = lambda s: re.compile(s, re.I)
ESPACO = r"espa[cç]o|sal[aã]o|casa de festa|casas de festa|ch[aá]cara|s[ií]tio|villa|quinta|mans[aã]o|haras|fazenda|buf+e|jardim|eventos"
FESTA = r"festa|evento|recep[cç]|casament|buf+e|salao|sal[aã]o|espa[cç]o|villa|ch[aá]cara|s[ií]tio|quinta|mans[aã]o|jardim|haras|fazenda|casar"
RULES = [
    ("Espaço da festa", {"8230002"}, None, False),
    ("Espaço da festa", {"9329899", "5590699", "6810202", "9329804"}, R(ESPACO), False),
    ("Espaço da festa", {"8230002"}, R(ESPACO), True),
    ("Buffet e bebidas", {"5620102"}, None, False),
    ("Buffet e bebidas", {"5620102"}, R(r"buf+e|buff|festa|evento|recep|casament"), True),
    ("Buffet e bebidas", {"5620104", "5611201", "5611203", "5611204"}, R(r"buf+e|buff|drink|bartender|coquetel|churrasc|catering|gastronomia para evento|casament"), False),
    ("Assessoria", {"8230001"}, R(r"cerimonia|assessor|wedding|casament|noiv|eventos|festa|organiza"), False),
    ("Fotografia e vídeo", {"7420001"}, None, False),
    ("Fotografia e vídeo", {"7420004"}, None, False),
    ("Música", {"9001906"}, None, False),
    ("Música", {"9001902", "9001999", "9001901", "9001903", "9001905"}, R(r"\bdj\b|banda|m[uú]sic|\bsom\b|orquestra|coral|quarteto|trio\b|violin|cantor|cerimonial|sonoriz|sax|piano|vocal|show"), False),
    ("Decoração e flores", {"4789002"}, None, False),
    ("Decoração e flores", {"7739003", "7729202"}, R(r"decor|festa|flor|floric|loca[cç][aã]o de|tenda|mesa posta|arranjo|buqu|cenograf|ambient|mob[ií]li|cadeira|louca"), False),
    ("Decoração e flores", {"8230001", "4759899", "4754703", "1359600"}, R(r"decor|flor|floric|arranjo|buqu|cenograf|ambient|tenda|mesa posta"), False),
    ("Bolo e doces", {"1091102", "4721101", "4721102", "4721104", "1093701", "5620104", "1099699"}, R(r"bolo|doce|confeit|cake|brigadeir|bem.?casad|sweet|cupcake|chocolat|cacau|torta|docinho|macaron|patisserie|cookie"), False),
    ("Trajes e beleza", {"7723300"}, R(r"noiv|bridal|ateli|alfaiat|traje|vestido|gala|festa|moda|aluguel|loca[cç]|closet|dress|maison"), False),
    ("Trajes e beleza", {"1412602", "4781400", "1412601"}, R(r"noiv|bridal|ateli|alfaiat|traje|vestido|rigor|dress|casament|gala|festa"), False),
    ("Trajes e beleza", {"9602501", "9602502", "9609201"}, R(r"noiv|maquiag|make ?up|bride|penteado|beauty|sal[aã]o de beleza|hair|studio"), False),
    ("Convites e papelaria", {"1813001", "1813099", "4761003", "5819100"}, R(r"convite|papelaria|personaliz|scrap|lembrancinh|gr[aá]fica|lembran[cç]a|caligraf"), False),
    ("Transporte", {"4923002", "4929901", "4929902"}, R(r"noiv|casament|limousine|limusine|vintage|cl[aá]ssic|antigo|luxo|eventos|festa|van"), False),
]
# nomes que nunca são fornecedores de casamento
EXCLUI = R(r"editora|software|tecnologia|consultoria|contab|advoc|clinica|cl[ií]nica|odonto|engenharia|imobili|seguros|logistica|log[ií]stica|medicina|farm[aá]c|igreja|minist[eé]rio|assist[eê]ncia t[eé]cnica|autope[cç]as|mudas|agro|viveiro|supermerc|posto de|mec[aâ]nica|hospital|laborat|escola|col[eé]gio|faculdade|associa[cç][aã]o|sindicato|condom[ií]nio|prefeitura|banco|financeira|cart[oó]rio|despachante|ag[eê]ncia digital|marketing|ag[eê]ncia de viagens|turismo|logist|intermedia|parque aqu|aquatic|loteamento|construtora|incorporadora|cerealista|transportes|aluguel de carro|rent a car|autom[oó]veis")
CNAE_ANY = set().union(*[r[1] for r in RULES])
SMALL = {"de", "da", "do", "das", "dos", "e", "para", "a", "o", "em"}

def norm(s): return unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().upper().strip()
def _word(i, w):
    lw = w.lower()
    if i and lw in SMALL: return lw
    if w.isupper() and w.isalpha() and len(w) <= 5 and not re.search(r"[AEIOU]", w): return w  # sigla (BTG, CWB, LSF)
    if re.fullmatch(r"[IVXLC]{1,5}", w) and len(w) > 1: return w  # numeral romano
    return w[:1].upper() + w[1:].lower() if w.isupper() or w.islower() else w
def nice(s):
    s = re.sub(r"\s+", " ", s.strip())
    return " ".join(_word(i, w) for i, w in enumerate(s.split(" ")))
def phone(ddd, tel):
    d = re.sub(r"\D", "", ddd or ""); t = re.sub(r"\D", "", tel or "")
    if len(d) < 2 or len(t) < 8: return None, False
    d = d[-2:]; mob = len(t) == 9 and t[0] == "9"
    f = f"({d}) {t[:-4]}-{t[-4:]}"; return f, mob

def curl(path, out, tentativas=40):
    """Baixa com retomada: se a conexão cair no meio (comum em arquivos de GBs), continua de onde parou."""
    for i in range(tentativas):
        r = subprocess.run(["curl", "-sS", "--fail", "-C", "-", "--retry", "3", "-u", f"{TOKEN}:", "-o", out, f"{BASE}/{path}"], capture_output=True, text=True)
        if r.returncode == 0: return
        if r.returncode == 33: os.remove(out); continue  # servidor não aceitou o resume: recomeça
        print(f"  conexão caiu ({r.returncode}), retomando… {i + 1}/{tentativas}", flush=True)
    raise RuntimeError(f"falha ao baixar {path}")
def latest():
    x = subprocess.run(["curl", "-sS", "-X", "PROPFIND", "-u", f"{TOKEN}:", "-H", "Depth: 1", BASE + "/"], capture_output=True, text=True, check=True).stdout
    return sorted(re.findall(r"/CNPJ/(\d{4}-\d{2})/", x))[-1]

def classify(cnae, sec, name):
    if EXCLUI.search(norm(name).lower()) or EXCLUI.search(name): return []
    cats = []
    for cat, codes, rx, allow_sec in RULES:
        primary = cnae in codes; secondary = bool(allow_sec and codes & sec)
        if not (primary or secondary): continue
        if rx is not None and not rx.search(name): continue
        if secondary and not primary and rx is None: continue
        if cat not in cats: cats.append(cat)
    return cats

PARTS = os.path.join(os.path.dirname(__file__), "..", ".rf-partes")
def slug(s): return re.sub(r"[^a-z0-9]+", "-", norm(s).lower()).strip("-")

def municipios(month, tmp):
    mz = f"{tmp}/m-{os.getpid()}.zip"; curl(f"{month}/Municipios.zip", mz)  # arquivo próprio: execuções paralelas não se atrapalham
    z = zipfile.ZipFile(mz); m = {c: n for c, n in csv.reader(io.StringIO(z.read(z.namelist()[0]).decode("latin-1")), delimiter=";")}; os.remove(mz); return m

def extrair(month, files):
    tmp = os.path.join(tempfile.gettempdir(), "rf_dl"); os.makedirs(tmp, exist_ok=True); mun = municipios(month, tmp); os.makedirs(PARTS, exist_ok=True)
    for f in files:
        if os.path.exists(f"{PARTS}/{f}.jsonl.ok"): print("já pronto:", f); continue
        p = f"{tmp}/{f}"; print("baixando", f, flush=True); curl(f"{month}/{f}", p)
        z = zipfile.ZipFile(p); n = 0
        with z.open(z.namelist()[0]) as fh, open(f"{PARTS}/{f}.jsonl", "w") as out:
            for row in csv.reader(io.TextIOWrapper(fh, encoding="latin-1", newline=""), delimiter=";"):
                if len(row) < 28 or row[5] != "02": continue  # só ATIVAS
                cnae = row[11]; sec = set(filter(None, row[12].split(",")))
                if cnae not in CNAE_ANY and not (sec & CNAE_ANY): continue
                name = row[4].strip()
                if len(name) < 3 or re.fullmatch(r"[\d\W]+", name): continue  # exige nome fantasia
                if EXCLUI.search(norm(name).lower()) or EXCLUI.search(name): continue
                tel, mob = phone(row[21], row[22])
                if not tel: tel, mob = phone(row[23], row[24])
                if not tel: continue
                cidade = mun.get(row[20], "")
                out.write(json.dumps({"uf": row[19], "cid": cidade, "n": nice(name)[:80], "raw": name[:80], "p": cnae, "s": sorted(sec & CNAE_ANY), "b": nice(row[17])[:50], "t": tel, "w": mob, "a": row[10][:4], "j": row[0] + row[1] + row[2]}, ensure_ascii=False) + "\n"); n += 1
        os.remove(p); open(f"{PARTS}/{f}.jsonl.ok", "w").close(); print(f"  {f}: {n} fornecedores", flush=True)

def nomes_ibge():
    """Nomes oficiais dos municípios (com acento) pelo IBGE, indexados por (UF, nome sem acento)."""
    x = subprocess.run(["curl", "-sS", "--fail", "--retry", "3", "https://servicodados.ibge.gov.br/api/v1/localidades/municipios"], capture_output=True, text=True, check=True).stdout
    return {(m["microrregiao"]["mesorregiao"]["UF"]["sigla"], norm(m["nome"])): m["nome"] for m in json.loads(x) if m.get("microrregiao")}

def montar(month):
    ibge = nomes_ibge()
    by = defaultdict(lambda: defaultdict(list)); seen = set(); names = {}
    for f in sorted(x for x in os.listdir(PARTS) if x.endswith(".jsonl")):
        if not os.path.exists(f"{PARTS}/{f}.ok"): print("ignorando incompleto:", f); continue
        for line in open(f"{PARTS}/{f}"):
            r = json.loads(line)
            if r["j"] in seen or not re.fullmatch(r"[A-Z]{2}", r["uf"]) or not r["cid"]: continue
            r["c"] = classify(r["p"], set(r["s"]), r["raw"])
            if not r["c"]: continue
            seen.add(r["j"]); sl = slug(r["cid"]); names[(r["uf"], sl)] = ibge.get((r["uf"], norm(r["cid"]))) or r["cid"].title()
            by[r["uf"]][sl].append({k: r[k] for k in ("n", "c", "b", "t", "w", "a", "j")})
    import shutil; shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT)
    total = 0; ufs = {}
    for uf, cities in by.items():
        os.makedirs(f"{OUT}/{uf}"); idx = []
        for sl, rows in cities.items():
            rows.sort(key=lambda r: r["a"])  # mais antigos primeiro
            json.dump({"cidade": names[(uf, sl)], "uf": uf, "mes": month, "itens": rows}, open(f"{OUT}/{uf}/{sl}.json", "w"), ensure_ascii=False, separators=(",", ":"))
            idx.append([sl, names[(uf, sl)], len(rows)]); total += len(rows)
        idx.sort(key=lambda x: -x[2]); json.dump(idx, open(f"{OUT}/{uf}/index.json", "w"), ensure_ascii=False, separators=(",", ":")); ufs[uf] = sum(x[2] for x in idx)
    json.dump({"mes": month, "total": total, "ufs": ufs}, open(f"{OUT}/index.json", "w"), separators=(",", ":"))
    print("total:", total)

def main():
    a = sys.argv[1:]
    if a and a[0] == "extrair": return extrair(a[1], a[2:])
    if a and a[0] == "montar": return montar(a[1])
    month = a[0] if a else latest(); extrair(month, [f"Estabelecimentos{i}.zip" for i in range(10)]); montar(month)

if __name__ == "__main__": main()
