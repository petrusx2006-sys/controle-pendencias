import type { OrderEvent } from "./order-history";
import type { ProductArt } from "./product-art";
export type Product = {
  art?: ProductArt;
  id: string;
  name: string;
  price: number | null;
  boxPrice?: number | null;
  archived?: boolean;
  extra?: boolean;
};
export type Sale = { kind: "box" | "mix" | "single"; group: number; name: string; cents: number };
export type Item = {
  sale?: Sale;
  id: string;
  productId: string;
  qty: number;
  type?: "L" | "M";
  delivered: boolean;
  extra?: boolean;
};
export type ShippingOption = { id: string; name: string; price: number | null };
export type Client = {
  history?: OrderEvent[];
  online?: { requestId: string; fingerprint: string; code: string; unread: boolean };
  id: string;
  name: string;
  createdAt?: string;
  orderDate?: string;
  deliveryBusinessDays?: number | undefined;
  paymentStatus?: "pending" | "confirmed";
  cancelled?: boolean;
  deliveredAt?: string | undefined;
  trackingCode?: string;
  telefone?: string;
  email?: string;
  paymentMethod?: string;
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
  imposto?: number | null;
  frete?: number | null;
  shippingOptions?: ShippingOption[];
  outras?: number | null;
  adicional?: number | null;
  adicionalNota?: string;
  // Quando o próprio cliente enviou os dados pelo link geral (só na tela, não fica nos pedidos).
  enviadoEm?: string | undefined;
};
export type Round = {
  id: string;
  name: string;
  products: Product[];
  clients: Client[];
  mixFee?: number | undefined;
  taxPerUnit?: number | undefined;
  pix?: string | undefined;
  extrasOpen?: boolean | undefined;
};
export type InventoryMovement = {
  id: string;
  at: string;
  author: string;
  productId: string;
  productName: string;
  delta: number;
  kind: "adjustment" | "release" | "return";
  clientId?: string;
  clientName?: string;
  itemId?: string;
  reason?: string;
};
export type Inventory = {
  balances: Record<string, number>;
  releases: Record<string, Record<string, number>>;
  movements: InventoryMovement[];
  operations: string[];
};
export type Data = {
  pendingClientCleanup?: string[];
  inventory?: Inventory;
  rounds: Round[];
  orderPhone?: string;
  importedRounds?: string[];
  productAliases?: Record<string, { productId: string; productName: string }>;
};

export const uid = () => Math.random().toString(36).slice(2, 10);

export function newRound(name: string): Round {
  return { id: uid(), name, products: [], clients: [] };
}

export function newClient(name: string): Client {
  return { id: uid(), name, createdAt: new Date().toISOString(), items: [] };
}

export function seed(): Data {
  return { rounds: [] };
}

// O preço do box fechado vale para dez unidades, inclusive se houver arredondamento.
export function lineTotal(item: Item, product?: Product) {
  if (item.sale)
    return Math.round((item.sale.cents * item.qty) / (item.sale.kind === "box" ? 10 : 1)) / 100;
  return product?.price == null ? null : product.price * item.qty;
}

// O total considera somente os produtos, inclusive itens antigos que tinham outra classificação.
export function clientTotals(c: Client, products: Product[]) {
  let produtos = 0;
  let pendentes = 0;
  for (const item of c.items) {
    const product = products.find((candidate) => candidate.id === item.productId);
    const subtotal = lineTotal(item, product);
    if (subtotal == null) pendentes++;
    else produtos += Math.round(subtotal * 100);
  }
  return { produtos: produtos / 100, total: produtos / 100, pendentes };
}

export const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function chargeMessage(c: Client, products: Product[]) {
  const t = clientTotals(c, products);
  const lines = c.items.map((item) => {
    const product = products.find((candidate) => candidate.id === item.productId);
    return `• ${item.qty} × ${item.sale?.name ?? product?.name ?? "Produto"}`;
  });
  return [
    `Olá, ${c.name}! Aqui é da organização do pedido.`,
    "",
    "Resumo do seu pedido:",
    ...lines,
    "",
    t.pendentes ? "Há produtos com preço a definir." : `Total: ${brl(t.total)}`,
    "",
    "Por favor, envie o comprovante após o pagamento. Obrigado!",
  ].join("\n");
}

// Dados antigos salvos só no navegador; usados uma vez para preencher a nuvem.
export const LEGACY_KEY = "compras-coletivas-v3";

// CPF e endereço ficam numa tabela própria, separada dos pedidos, para que o
// formulário público possa gravar só esses campos.
export const CONTACT_FIELDS = [
  "nome_completo",
  "cpf",
  "rua",
  "numero",
  "bairro",
  "complemento",
  "cidade",
  "estado",
  "cep",
] as const;
export type ContactField = (typeof CONTACT_FIELDS)[number];
export type Contact = { client_id: string } & Record<ContactField, string>;
export type ContactRow = Contact & { updated_at?: string; submitted_at?: string | null };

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
