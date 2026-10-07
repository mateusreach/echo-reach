// ---------------------------------------------------------------------------
// Echo · Datas do calendário: feriados, datas comerciais e datas por ramo
// Sem dependências: calcula as datas móveis (Carnaval, Páscoa, Dia das Mães,
// Black Friday…) para qualquer ano. A agência liga/desliga o que aparece; cada
// cliente escolhe os ramos dele e acrescenta as próprias datas (aniversário etc.).
// ---------------------------------------------------------------------------

export type DateKind = "feriado" | "comercial" | "segmento" | "aniversario" | "marca" | "outro";
export type DateSpan = "dia" | "semana" | "mes";
export type CalDate = { key: string; title: string; kind: DateKind; start: string; end: string; span: DateSpan; segment?: string; source: "sistema" | "agencia" | "cliente" };

type Rule =
  | { type: "fixo"; m: number; d: number }
  | { type: "pascoa"; offset: number }
  | { type: "nth"; m: number; weekday: number; n: number }
  | { type: "mes"; m: number }
  | { type: "blackfriday"; offset?: number }
  | { type: "diaDoAno"; n: number };
type Builtin = { key: string; title: string; kind: DateKind; rule: Rule; segment?: string };

export const SEGMENTS: { key: string; label: string; match: RegExp }[] = [
  { key: "saude", label: "Saúde", match: /sa[uú]de|m[eé]dic|cl[ií]nic|hospital|dermat|psic|nutri|fisio|enferm|farm[aá]c|laborat/i },
  { key: "odontologia", label: "Odontologia", match: /odonto|dent/i },
  { key: "beleza", label: "Beleza e estética", match: /beleza|est[eé]tic|cabel|cachos|maquia|cosm[eé]t|perfum|fragr[aâ]ncia|unha|sal[aã]o/i },
  { key: "moda", label: "Moda", match: /moda|roupa|vestu|ateli|cal[cç]ad|joia|acess[oó]r/i },
  { key: "alimentacao", label: "Alimentação", match: /aliment|restaur|caf[eé]|gourmet|empório|emporio|padar|confeit|doce|p[aã]o|pizza|hamb|bebida|bar\b/i },
  { key: "pet", label: "Pet", match: /\bpet|veterin|animal|cachorr|gato/i },
  { key: "educacao", label: "Educação", match: /educa|escola|curso|ensino|faculdade|professor/i },
  { key: "juridico", label: "Jurídico", match: /jur[ií]d|advoca|advog|direito/i },
  { key: "imobiliario", label: "Imobiliário e arquitetura", match: /imob|im[oó]ve|arquitet|constru|decora|interiores/i },
  { key: "fitness", label: "Fitness e esporte", match: /fitness|academia|esport|treino|pilates|crossfit|yoga/i },
  { key: "tecnologia", label: "Tecnologia", match: /tecnolog|software|digital|\bti\b|games?|app/i },
  { key: "automotivo", label: "Automotivo", match: /auto|ve[ií]cul|carro|motor|oficina/i },
  { key: "turismo", label: "Turismo", match: /turism|viage|hotel|pousada/i },
];

const B = (key: string, title: string, kind: DateKind, rule: Rule, segment?: string): Builtin => ({ key, title, kind, rule, segment });
const fixo = (m: number, d: number): Rule => ({ type: "fixo", m, d });

/** Datas que o sistema já conhece. A chave é estável para a agência poder desligar uma data. */
export const BUILTIN_DATES: Builtin[] = [
  // Feriados nacionais (e os pontos facultativos mais usados no planejamento)
  B("confraternizacao", "Confraternização Universal", "feriado", fixo(1, 1)),
  B("carnaval-seg", "Carnaval (segunda)", "feriado", { type: "pascoa", offset: -48 }),
  B("carnaval-ter", "Carnaval", "feriado", { type: "pascoa", offset: -47 }),
  B("sexta-santa", "Sexta-feira Santa", "feriado", { type: "pascoa", offset: -2 }),
  B("tiradentes", "Tiradentes", "feriado", fixo(4, 21)),
  B("trabalho", "Dia do Trabalho", "feriado", fixo(5, 1)),
  B("corpus-christi", "Corpus Christi", "feriado", { type: "pascoa", offset: 60 }),
  B("independencia", "Independência do Brasil", "feriado", fixo(9, 7)),
  B("aparecida", "Nossa Senhora Aparecida", "feriado", fixo(10, 12)),
  B("finados", "Finados", "feriado", fixo(11, 2)),
  B("republica", "Proclamação da República", "feriado", fixo(11, 15)),
  B("consciencia-negra", "Dia da Consciência Negra", "feriado", fixo(11, 20)),
  B("natal-feriado", "Natal", "feriado", fixo(12, 25)),
  // Datas comerciais gerais
  B("mulher", "Dia Internacional da Mulher", "comercial", fixo(3, 8)),
  B("consumidor", "Dia do Consumidor", "comercial", fixo(3, 15)),
  B("pascoa", "Páscoa", "comercial", { type: "pascoa", offset: 0 }),
  B("maes", "Dia das Mães", "comercial", { type: "nth", m: 5, weekday: 0, n: 2 }),
  B("namorados", "Dia dos Namorados", "comercial", fixo(6, 12)),
  B("sao-joao", "São João", "comercial", fixo(6, 24)),
  B("avos", "Dia dos Avós", "comercial", fixo(7, 26)),
  B("pais", "Dia dos Pais", "comercial", { type: "nth", m: 8, weekday: 0, n: 2 }),
  B("cliente", "Dia do Cliente", "comercial", fixo(9, 15)),
  B("criancas", "Dia das Crianças", "comercial", fixo(10, 12)),
  B("halloween", "Halloween", "comercial", fixo(10, 31)),
  B("black-friday", "Black Friday", "comercial", { type: "blackfriday" }),
  B("cyber-monday", "Cyber Monday", "comercial", { type: "blackfriday", offset: 3 }),
  B("natal", "Natal", "comercial", fixo(12, 25)),
  B("reveillon", "Réveillon", "comercial", fixo(12, 31)),
  // Saúde
  B("janeiro-branco", "Janeiro Branco · saúde mental", "segmento", { type: "mes", m: 1 }, "saude"),
  B("farmaceutico", "Dia do Farmacêutico", "segmento", fixo(1, 20), "saude"),
  B("cancer-mundial", "Dia Mundial do Câncer", "segmento", fixo(2, 4), "saude"),
  B("saude-mundial", "Dia Mundial da Saúde", "segmento", fixo(4, 7), "saude"),
  B("enfermagem", "Dia Internacional da Enfermagem", "segmento", fixo(5, 12), "saude"),
  B("sem-tabaco", "Dia Mundial sem Tabaco", "segmento", fixo(5, 31), "saude"),
  B("psicologo", "Dia do Psicólogo", "segmento", fixo(8, 27), "saude"),
  B("nutricionista", "Dia do Nutricionista", "segmento", fixo(8, 31), "saude"),
  B("setembro-amarelo", "Setembro Amarelo", "segmento", { type: "mes", m: 9 }, "saude"),
  B("outubro-rosa", "Outubro Rosa", "segmento", { type: "mes", m: 10 }, "saude"),
  B("fisioterapeuta", "Dia do Fisioterapeuta", "segmento", fixo(10, 13), "saude"),
  B("medico", "Dia do Médico", "segmento", fixo(10, 18), "saude"),
  B("novembro-azul", "Novembro Azul", "segmento", { type: "mes", m: 11 }, "saude"),
  B("diabetes", "Dia Mundial do Diabetes", "segmento", fixo(11, 14), "saude"),
  // Odontologia
  B("saude-bucal", "Dia Mundial da Saúde Bucal", "segmento", fixo(3, 20), "odontologia"),
  B("dentista", "Dia do Dentista", "segmento", fixo(10, 25), "odontologia"),
  // Beleza e estética
  B("batom", "Dia do Batom", "segmento", fixo(7, 29), "beleza"),
  B("beleza", "Dia da Beleza", "segmento", fixo(9, 9), "beleza"),
  // Moda
  B("costureira", "Dia da Costureira", "segmento", fixo(5, 25), "moda"),
  // Alimentação
  B("queijo", "Dia do Queijo", "segmento", fixo(1, 20), "alimentacao"),
  B("cafe-nacional", "Dia Nacional do Café", "segmento", fixo(5, 24), "alimentacao"),
  B("hamburguer", "Dia do Hambúrguer", "segmento", fixo(5, 28), "alimentacao"),
  B("chocolate", "Dia Mundial do Chocolate", "segmento", fixo(7, 7), "alimentacao"),
  B("pizza", "Dia da Pizza", "segmento", fixo(7, 10), "alimentacao"),
  B("sorvete", "Dia do Sorvete", "segmento", fixo(9, 23), "alimentacao"),
  B("cafe-internacional", "Dia Internacional do Café", "segmento", fixo(10, 1), "alimentacao"),
  B("alimentacao", "Dia Mundial da Alimentação", "segmento", fixo(10, 16), "alimentacao"),
  // Pet
  B("gato", "Dia Internacional do Gato", "segmento", fixo(8, 8), "pet"),
  B("cachorro", "Dia do Cachorro", "segmento", fixo(8, 26), "pet"),
  B("veterinario", "Dia do Veterinário", "segmento", fixo(9, 9), "pet"),
  B("animais", "Dia Mundial dos Animais", "segmento", fixo(10, 4), "pet"),
  // Educação
  B("livro", "Dia Mundial do Livro", "segmento", fixo(4, 23), "educacao"),
  B("estudante", "Dia do Estudante", "segmento", fixo(8, 11), "educacao"),
  B("professor", "Dia do Professor", "segmento", fixo(10, 15), "educacao"),
  // Jurídico
  B("advogado", "Dia do Advogado", "segmento", fixo(8, 11), "juridico"),
  // Imobiliário e arquitetura
  B("corretor", "Dia do Corretor de Imóveis", "segmento", fixo(8, 27), "imobiliario"),
  B("arquiteto", "Dia do Arquiteto", "segmento", fixo(12, 15), "imobiliario"),
  // Fitness
  B("atividade-fisica", "Dia Mundial da Atividade Física", "segmento", fixo(4, 6), "fitness"),
  B("educacao-fisica", "Dia do Profissional de Educação Física", "segmento", fixo(9, 1), "fitness"),
  // Tecnologia
  B("internet", "Dia da Internet", "segmento", fixo(5, 17), "tecnologia"),
  B("gamer", "Dia do Gamer", "segmento", fixo(8, 29), "tecnologia"),
  B("programador", "Dia do Programador", "segmento", { type: "diaDoAno", n: 256 }, "tecnologia"),
  // Automotivo
  B("motorista", "Dia do Motorista", "segmento", fixo(7, 25), "automotivo"),
  B("mecanico", "Dia do Mecânico", "segmento", fixo(12, 20), "automotivo"),
  // Turismo
  B("turismo", "Dia Mundial do Turismo", "segmento", fixo(9, 27), "turismo"),
];

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const fromDate = (x: Date) => iso(x.getFullYear(), x.getMonth() + 1, x.getDate());
const lastDay = (y: number, m: number) => new Date(y, m, 0).getDate();

/** Domingo de Páscoa (algoritmo gregoriano anônimo). */
export function easter(y: number): Date {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day);
}

function resolve(rule: Rule, y: number): { start: string; end: string; span: DateSpan } {
  switch (rule.type) {
    case "fixo": return { start: iso(y, rule.m, rule.d), end: iso(y, rule.m, rule.d), span: "dia" };
    case "pascoa": { const e = easter(y); e.setDate(e.getDate() + rule.offset); const s = fromDate(e); return { start: s, end: s, span: "dia" }; }
    case "nth": {
      const first = new Date(y, rule.m - 1, 1);
      const day = 1 + ((7 + rule.weekday - first.getDay()) % 7) + 7 * (rule.n - 1);
      return { start: iso(y, rule.m, day), end: iso(y, rule.m, day), span: "dia" };
    }
    case "mes": return { start: iso(y, rule.m, 1), end: iso(y, rule.m, lastDay(y, rule.m)), span: "mes" };
    case "blackfriday": {
      // Sexta depois da quarta quinta-feira de novembro (Thanksgiving).
      const first = new Date(y, 10, 1);
      const thursday = 1 + ((7 + 4 - first.getDay()) % 7) + 21;
      const x = new Date(y, 10, thursday + 1 + (rule.offset ?? 0));
      const s = fromDate(x); return { start: s, end: s, span: "dia" };
    }
    case "diaDoAno": { const x = new Date(y, 0, rule.n); const s = fromDate(x); return { start: s, end: s, span: "dia" }; }
  }
}

/** Aplica a duração: semana = segunda a domingo da data; mês = mês inteiro. */
export function spanRange(date: string, span: DateSpan): { start: string; end: string } {
  const [y, m, d] = date.split("-").map(Number);
  if (span === "mes") return { start: iso(y, m, 1), end: iso(y, m, lastDay(y, m)) };
  if (span === "semana") {
    const x = new Date(y, m - 1, d);
    const mon = new Date(x); mon.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
    return { start: fromDate(mon), end: fromDate(sun) };
  }
  return { start: date, end: date };
}

export type CalendarSettings = { showHolidays: boolean; showCommercial: boolean; segments: string[]; disabledKeys: string[]; birthday: string | null; birthdaySpan: DateSpan };
export type CustomDate = { id: string; title: string; kind: DateKind; month: number; day: number; year: number | null; span: DateSpan; scope: "agencia" | "cliente" };
export const DEFAULT_SETTINGS: CalendarSettings = { showHolidays: true, showCommercial: true, segments: [], disabledKeys: [], birthday: null, birthdaySpan: "dia" };

/** Ramos sugeridos pelo texto do segmento do cliente (ex.: "Dermatologia" → Saúde). */
export function suggestSegments(text: string | null | undefined): string[] {
  if (!text) return [];
  return SEGMENTS.filter((s) => s.match.test(text)).map((s) => s.key);
}

/**
 * Todas as datas que caem (ou cruzam) o intervalo [from, to], já filtradas pelas configurações:
 * agência (feriados, comerciais, datas desligadas, datas da agência) + cliente (ramos, aniversário,
 * datas do cliente). Configuração do cliente soma à da agência; desligar vale das duas.
 */
export function datesBetween(from: string, to: string, opts: { agency: CalendarSettings; client?: CalendarSettings | null; custom?: CustomDate[] }): CalDate[] {
  const { agency, client } = opts;
  const disabled = new Set([...agency.disabledKeys, ...(client?.disabledKeys ?? [])]);
  const showHolidays = agency.showHolidays && (client?.showHolidays ?? true);
  const showCommercial = agency.showCommercial && (client?.showCommercial ?? true);
  const segments = new Set(client?.segments ?? []);
  const years = [];
  for (let y = Number(from.slice(0, 4)) - 1; y <= Number(to.slice(0, 4)) + 1; y++) years.push(y);
  const out: CalDate[] = [];
  const push = (x: CalDate) => { if (x.end >= from && x.start <= to) out.push(x); };
  for (const y of years) {
    for (const b of BUILTIN_DATES) {
      if (disabled.has(b.key)) continue;
      if (b.kind === "feriado" && !showHolidays) continue;
      if (b.kind === "comercial" && !showCommercial) continue;
      if (b.kind === "segmento" && !(b.segment && segments.has(b.segment))) continue;
      // Natal aparece uma vez: como feriado se feriados estão ligados, senão como data comercial.
      if (b.key === "natal" && showHolidays && !disabled.has("natal-feriado")) continue;
      const r = resolve(b.rule, y);
      push({ key: `${b.key}:${y}`, title: b.title, kind: b.kind, start: r.start, end: r.end, span: r.span, segment: b.segment, source: "sistema" });
    }
    for (const c of opts.custom ?? []) {
      if (c.year && c.year !== y) continue;
      if (c.day > lastDay(y, c.month)) continue;
      const r = spanRange(iso(y, c.month, c.day), c.span);
      push({ key: `custom:${c.id}:${y}`, title: c.title, kind: c.kind, start: r.start, end: r.end, span: c.span, source: c.scope });
    }
    if (client?.birthday) {
      const [, m, d] = client.birthday.split("-").map(Number);
      if (d <= lastDay(y, m)) {
        const r = spanRange(iso(y, m, d), client.birthdaySpan);
        const age = y - Number(client.birthday.slice(0, 4));
        const label = client.birthdaySpan === "mes" ? "Mês de aniversário" : client.birthdaySpan === "semana" ? "Semana de aniversário" : "Aniversário";
        push({ key: `birthday:${y}`, title: `${label} da marca${age > 0 ? ` · ${age} anos` : ""}`, kind: "aniversario", start: r.start, end: r.end, span: client.birthdaySpan, source: "cliente" });
      }
    }
  }
  return out.sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title, "pt-BR"));
}

/** Lista para a tela de configuração (com a data deste ano). */
export function builtinCatalog(year: number) {
  return BUILTIN_DATES.map((b) => ({ ...b, ...resolve(b.rule, year) }));
}
