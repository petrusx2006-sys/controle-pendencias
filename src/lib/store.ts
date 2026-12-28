import { SECOND_ORDERS, SECOND_PRODUCTS, SECOND_ROUND_ID } from "./second-round";

export type Product = { id: string; name: string; price: number | null; extra?: boolean };
export type Item = { id: string; productId: string; qty: number; type: "L" | "M"; delivered: boolean; extra?: boolean };
export type ShippingOption = { id: string; name: string; price: number | null };
export type Client = {
  id: string;
  name: string;
  telefone?: string;
  nome_completo?: string;
  cpf?: string;
  rua?: string;
  numero?: string;
  bairro?: string;
  complemento?: string;
  cidade?: string;
  estado?: string;
  cep?: string;
  items: Item[];
  imposto: number | null;
  frete: number | null;
  shippingOptions?: ShippingOption[];
  outras: number | null;
  adicional: number | null;
  adicionalNota: string;
  // Quando o próprio cliente enviou os dados pelo link geral (só na tela, não fica nos pedidos).
  enviadoEm?: string | undefined;
};
export type Round = { id: string; name: string; products: Product[]; clients: Client[]; mixFee?: number | undefined; taxPerUnit?: number | undefined; pix?: string | undefined; extrasOpen?: boolean | undefined };
export type Data = { rounds: Round[]; importedRounds?: string[] };

export const MIX_FEE = 35;
export const FIRST_ROUND_MIX_FEE = 17.5;
export const roundMixFee = (r: Round) => r.mixFee ?? MIX_FEE;

// Garante a taxa de mix de R$ 17,50 na 1ª compra salva antes desta regra existir.
export function migrateMixFees(data: Data): Data {
  return { ...data, rounds: data.rounds.map((r) => (r.mixFee == null && r.name.trim() === "1ª Compra Coletiva" ? { ...r, mixFee: FIRST_ROUND_MIX_FEE } : r)) };
}
export const uid = () => Math.random().toString(36).slice(2, 10);

export function newRound(name: string): Round {
  return { id: uid(), name, products: [], clients: [], mixFee: 0 };
}

// Tabela de preços do 1º RAPPE — 1ª Compra Coletiva
const PRODUCTS: [string, string, number | null][] = [
  ["reta", "Retatrutida 60mg", 260],
  ["tirz", "Tirzepatida 60mg", 230.6],
  ["ghk", "GHK-Cu 100mg", 106.3],
  ["klow", "Klow 80mg", 235],
  ["glow", "Glow 70mg", 220.7],
  ["nad", "NAD+ 1000mg", 150],
  ["cagri", "Cagrilintide 10mg", 271],
  ["aod", "AOD-9604 10mg", 250],
  ["semax", "Semax 10mg", 132],
  ["selank", "Selank 10mg", 132],
  ["slup", "SLU-PP-332 10mg", 215],
  ["wolv", "Wolverine (BPC157 + TB500) 20mg", 202.8],
  ["ghfrag15", "GH-Frag 15mg", 332],
  ["lemon", "Lemon Bottle 10ml", 146],
  ["cbl", "CBL514 40mg", 325],
  ["cjc", "CJC-1295 + Ipamorelin 10mg", 210],
  ["kpv", "KPV 10mg", 185],
  ["ss31", "SS-31 50mg", 353],
  ["mots", "MOTS-C 40mg", 296],
  ["ara", "ARA-290 10mg", 160],
];

type O = [string, number, "L" | "M"];
const ORDERS: [string, O[], number?, string?][] = [
  ["Alex Santos", [["ghk", 1, "L"]]],
  ["Ana Paula", [["ghk", 1, "L"]]],
  ["Anastácia", [["reta", 2, "L"]]],
  ["Carina Bitencourt", [["reta", 1, "M"], ["ghk", 1, "M"]]],
  ["Carlos", [["nad", 1, "L"], ["mots", 1, "M"], ["ara", 1, "M"]]],
  ["Cícera Cristina Araujo", [["aod", 2, "M"]]],
  ["Darci", [["reta", 3, "L"], ["tirz", 1, "M"], ["ghk", 2, "L"], ["glow", 2, "M"]]],
  ["Deusa", [["ghk", 3, "L"], ["nad", 1, "L"]]],
  ["Diego Maester", [["reta", 1, "M"]]],
  ["Fabiano G.", [["glow", 1, "M"]]],
  ["Filipe Nunes", [["reta", 1, "L"], ["ghk", 1, "M"], ["nad", 3, "L"], ["cagri", 1, "M"], ["aod", 1, "M"], ["ss31", 3, "M"], ["mots", 5, "M"]]],
  ["Gabriel Felipe", [["klow", 1, "M"], ["glow", 1, "M"]]],
  ["Gabriel Oliveira", [["reta", 1, "L"]]],
  ["Grace Almeida", [["wolv", 2, "M"]]],
  ["Jacqueline", [["reta", 1, "L"], ["ghk", 1, "L"]]],
  ["Leonardo Carvalho", [["ghk", 1, "L"]]],
  ["Lucas Trassi", [["tirz", 1, "M"], ["semax", 1, "M"]]],
  ["Marta Leite", [["klow", 1, "M"], ["wolv", 2, "M"]]],
  ["Michelle Bomfim", [["aod", 1, "M"], ["semax", 1, "M"], ["selank", 1, "M"]]],
  ["Monica", [["mots", 1, "M"]]],
  ["Nivia", [["reta", 2, "M"], ["ghk", 2, "M"], ["nad", 2, "L"], ["wolv", 1, "M"]]],
  ["Renata", [["reta", 1, "M"], ["klow", 1, "M"], ["glow", 1, "M"], ["ghfrag15", 1, "M"]]],
  ["Rosemary Mendes", [["reta", 1, "L"], ["cagri", 1, "M"]]],
  ["Rosemeiry", [["ghk", 1, "L"], ["semax", 1, "M"], ["cjc", 1, "M"], ["kpv", 1, "M"], ["mots", 1, "M"]], 285, "Desistência posterior"],
  ["Shirlei", [["kpv", 1, "M"], ["mots", 1, "M"]], 285, "Desistência posterior"],
  ["Simeire", [["reta", 1, "L"], ["aod", 1, "M"]]],
  ["Valdemio", [["nad", 2, "L"]]],
  ["Vania", [["ghk", 1, "M"], ["cjc", 1, "M"], ["kpv", 1, "M"], ["aod", 1, "M"]], 250, "Desistência posterior"],
  ["Virginia", [["tirz", 1, "M"], ["nad", 1, "L"]]],
  ["Walquiria", [["tirz", 1, "M"], ["ghk", 1, "M"]]],
  ["William Souza", [["cagri", 1, "M"]]],
];

export function newClient(name: string): Client {
  return { id: uid(), name, items: [], imposto: null, frete: null, outras: null, adicional: null, adicionalNota: "" };
}

export function seed(): Data {
  return {
    importedRounds: [SECOND_ROUND_ID],
    rounds: [
      {
        id: uid(),
        name: "1ª Compra Coletiva",
        mixFee: FIRST_ROUND_MIX_FEE,
        products: PRODUCTS.map(([id, name, price]) => ({ id, name, price })),
        clients: ORDERS.map(([name, items, ad, nota]) => ({
          ...newClient(name),
          adicional: ad ?? null,
          adicionalNota: nota ?? "",
          items: items.map(([productId, qty, type]) => ({ id: uid(), productId, qty, type, delivered: false })),
        })),
      },
      secondRound(),
    ],
  };
}

export function secondRound(): Round {
  return {
    id: SECOND_ROUND_ID,
    name: "2ª Compra Coletiva",
    mixFee: MIX_FEE,
    products: SECOND_PRODUCTS.map(([id, name, price]) => ({ id, name, price })),
    clients: SECOND_ORDERS.map(([name, items]) => ({
      ...newClient(name),
      items: items.map(([productId, qty, type]) => ({ id: uid(), productId, qty, type, delivered: false })),
    })).sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
  };
}

// Append only once, preserving saved prices, orders, charges and delivery states.
export function importSecondRound(data: Data): Data {
  if (data.importedRounds?.includes(SECOND_ROUND_ID)) return data;
  const exists = data.rounds.some((r) => r.id === SECOND_ROUND_ID || r.name.trim() === "2ª Compra Coletiva");
  return {
    ...data,
    rounds: exists ? data.rounds : [...data.rounds, secondRound()],
    importedRounds: [...(data.importedRounds ?? []), SECOND_ROUND_ID],
  };
}

export const roundTaxPerUnit = (r: Round) => r.taxPerUnit ?? 0;

// Imposto = valor por produto (definido na compra) × unidades pedidas pelo cliente, (L) e (M).
// Produtos extras não pagam imposto. O valor adicional soma o adicional manual e os extras pagos;
// "cobrancas" = imposto + frete + valor adicional, mostrado separado na ficha.
export function clientTotals(c: Client, products: Product[], mixFee = MIX_FEE, taxPerUnit = 0) {
  let produtos = 0;
  let mix = 0;
  let pendentes = 0;
  let unidades = 0;
  let extras = 0;
  for (const i of c.items) {
    const p = products.find((x) => x.id === i.productId);
    if (p?.price == null) pendentes++;
    else if (i.extra || p.extra) extras += p.price * i.qty;
    else produtos += p.price * i.qty;
    if (i.type === "M") mix += mixFee * i.qty;
    if (!i.extra && !p?.extra) unidades += i.qty;
  }
  const imposto = taxPerUnit * unidades;
  const adicionalTotal = (c.adicional ?? 0) + extras;
  const cobrancas = imposto + (c.frete ?? 0) + adicionalTotal;
  const total = produtos + mix + (c.outras ?? 0) + cobrancas;
  return { produtos, extras, mix, imposto, unidades, adicionalTotal, cobrancas, total, pendentes };
}

export const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Cobrança do cliente: sem Lote/Mix e sem imposto. Com transportadoras, cada
// opção numerada traz apenas o valor do frete; sem elas, mantém o frete único.
export function chargeMessage(c: Client, products: Product[], pix: string) {
  const t = clientTotals(c, products, 0, 0);
  const lines = c.items.map((i) => {
    const p = products.find((x) => x.id === i.productId);
    return `• ${i.qty} × ${p?.name ?? "Produto"}${i.extra || p?.extra ? " — extra" : ""}`;
  });
  const options = c.shippingOptions ?? [];
  const values = options.length
    ? [
        ...(t.adicionalTotal > 0 ? [`Valor dos extras: ${brl(t.adicionalTotal)}`, ""] : []),
        "Opções de envio (escolha uma):",
        ...options.map((option, index) => {
          const price = option.price ?? 0;
          return `[${index + 1}] ${option.name.trim() || `Transportadora ${index + 1}`} — ${brl(price)}`;
        }),
      ]
    : [
        "Valores a pagar:",
        `• Frete: ${brl(c.frete ?? 0)}`,
        ...(t.adicionalTotal > 0 ? [`• Extras: ${brl(t.adicionalTotal)}`] : []),
        `Total: ${brl((c.frete ?? 0) + t.adicionalTotal)}`,
      ];
  return [
    `Olá, ${c.name}! Aqui é da organização da compra coletiva.`,
    "",
    "Resumo do seu pedido:",
    ...lines,
    "",
    ...values,
    "",
    `Chave PIX: ${pix || "(a informar)"}`,
    "",
    options.length
      ? "Ao pagar, informe o número da opção escolhida e envie o comprovante por aqui. Obrigado!"
      : "Por favor, envie o comprovante após o pagamento. Obrigado!",
  ].join("\n");
}

// Dados antigos salvos só no navegador; usados uma vez para preencher a nuvem.
export const LEGACY_KEY = "compras-coletivas-v3";

// CPF e endereço ficam numa tabela própria, separada dos pedidos, para que o
// formulário público possa gravar só esses campos.
export const CONTACT_FIELDS = ["nome_completo", "cpf", "rua", "numero", "bairro", "complemento", "cidade", "estado", "cep"] as const;
export type ContactField = (typeof CONTACT_FIELDS)[number];
export type Contact = { client_id: string } & Record<ContactField, string>;
export type ContactRow = Contact & { submitted_at?: string | null };

export const contactKey = (c: Partial<Record<ContactField, string | null | undefined>>) =>
  CONTACT_FIELDS.map((f) => c[f] ?? "").join("\u0001");
export const EMPTY_CONTACT_KEY = contactKey({});

// Separa pedidos (sem CPF/endereço) dos contatos de cada cliente.
export function splitContacts(data: Data): { blob: Data; contacts: Contact[] } {
  const contacts: Contact[] = [];
  const rounds = data.rounds.map((r) => ({
    ...r,
    clients: r.clients.map((c) => {
      const { enviadoEm: _e, ...rest } = c;
      const contact = { client_id: c.id } as Contact;
      for (const f of CONTACT_FIELDS) {
        contact[f] = c[f] ?? "";
        delete rest[f];
      }
      contacts.push(contact);
      return rest;
    }),
  }));
  return { blob: { ...data, rounds }, contacts };
}

// Junta os contatos salvos na nuvem às fichas; clientes sem contato mantêm o que já têm.
export function mergeContacts(data: Data, rows: ContactRow[]): Data {
  const byId = new Map(rows.map((r) => [r.client_id, r]));
  return {
    ...data,
    rounds: data.rounds.map((r) => ({
      ...r,
      clients: r.clients.map((c) => {
        const row = byId.get(c.id);
        if (!row) return c;
        const next: Client = { ...c, enviadoEm: row.submitted_at ?? undefined };
        for (const f of CONTACT_FIELDS) next[f] = row[f] ?? "";
        return next;
      }),
    })),
  };
}
