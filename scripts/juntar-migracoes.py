"""
Echo · junta as migrações de supabase/migrations-fonte em 3 partes em
supabase/migrations (para o Lovable aplicar com 3 aprovações em vez de 22).
Uso: python3 scripts/juntar-migracoes.py
"""
import glob, os
ROOT = os.path.join(os.path.dirname(__file__), "..", "supabase")
src = sorted(glob.glob(os.path.join(ROOT, "migrations-fonte", "*.sql")))
PARTS = [
    ("20260930000001_echo_parte1_base.sql", "Parte 1 de 3 · esquema-base (tabelas, permissões, RLS, primeiro acesso)", lambda n: n < "20260916"),
    ("20260930000002_echo_parte2_operacao.sql", "Parte 2 de 3 · Workspace, Espaço 360, carteira de clientes e arquivo da Fina", lambda n: "20260916" <= n < "20260929"),
    ("20260930000003_echo_parte3_like_busca.sql", "Parte 3 de 3 · aparência, Like, notificações, links externos, busca e índices", lambda n: n >= "20260929"),
]
out = os.path.join(ROOT, "migrations")
os.makedirs(out, exist_ok=True)
for fname, title, pick in PARTS:
    files = [f for f in src if pick(os.path.basename(f))]
    with open(os.path.join(out, fname), "w") as w:
        w.write(f"-- =========================================================================\n-- Echo · {title}\n-- Gerado por scripts/juntar-migracoes.py a partir de supabase/migrations-fonte/.\n-- Contém, em ordem: {', '.join(os.path.basename(f) for f in files)}\n-- =========================================================================\n")
        for f in files:
            w.write(f"\n\n-- >>>>>>>>>> {os.path.basename(f)} >>>>>>>>>>\n")
            w.write(open(f).read().rstrip() + "\n")
    print(fname, len(files), "arquivos", round(os.path.getsize(os.path.join(out, fname)) / 1024), "KB")
