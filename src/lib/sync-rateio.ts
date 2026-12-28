import { z } from "zod";
import { CONTACT_FIELDS, type Client, type Data, type Item, type Product } from "./store";

const id = z.string().trim().min(1).max(100);
const text = z.string().max(200);
const name = z.string().trim().min(1).max(200);
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLowerCase();
const product = z.object({ id: id.optional(), name, price: z.number().finite().min(0).max(10000000).nullable(), extra: z.boolean().optional() }).strict();
const item = z.object({
  id: id.optional(),
  productId: id.optional(),
  productName: name.optional(),
  qty: z.number().int().min(1).max(10000),
  type: z.enum(["L", "M"]),
  extra: z.boolean().optional(),
  delivered: z.boolean().optional(),
}).strict().refine((i) => Boolean(i.productId || i.productName), "Informe o produto do item.");
const client = z.object({
  id: id.optional(),
  name,
  telefone: z.string().max(30).optional(),
  items: z.array(item).max(500),
}).strict();
const contact = z.object({
  client_id: id.optional(),
  client_name: name.optional(),
  nome_completo: text.optional(), cpf: text.optional(), cep: text.optional(),
  rua: text.optional(), numero: text.optional(), complemento: text.optional(),
  bairro: text.optional(), cidade: text.optional(), estado: z.string().max(2).optional(),
}).strict().refine((c) => Boolean(c.client_id || c.client_name), "Informe o cliente do contato.");

export const syncPayloadSchema = z.object({
  round_id: id,
  products: z.array(product).max(2000).optional(),
  clients: z.array(client).max(2000),
  contacts: z.array(contact).max(2000).default([]),
}).strict().superRefine((value, ctx) => {
  const unique = (values: string[], path: (string | number)[]) => {
    if (new Set(values).size !== values.length) ctx.addIssue({ code: "custom", path, message: "Identificadores duplicados." });
  };
  const present = (values: (string | undefined)[]) => values.filter((v): v is string => v !== undefined);
  unique(present(value.clients.map((c) => c.id)), ["clients"]);
  unique(value.clients.map((c) => normalize(c.name)), ["clients"]);
  unique(present(value.contacts.map((c) => c.client_id)), ["contacts"]);
  unique(present(value.contacts.map((c) => c.client_name?.trim())).map(normalize), ["contacts"]);
  unique(present((value.products ?? []).map((p) => p.id)), ["products"]);
  unique((value.products ?? []).map((p) => normalize(p.name)), ["products"]);
  value.clients.forEach((c, index) => unique(present(c.items.map((i) => i.id)), ["clients", index, "items"]));
  if (value.contacts.some((c) => !value.clients.some((v) => c.client_id ? v.id === c.client_id : normalize(v.name) === normalize(c.client_name ?? "")))) {
    ctx.addIssue({ code: "custom", path: ["contacts"], message: "Contato sem cliente nesta sincronização." });
  }
});
export type SyncPayload = z.infer<typeof syncPayloadSchema>;
export type SyncContacts = ({ client_id: string } & Partial<Record<(typeof CONTACT_FIELDS)[number], string>>)[];

export class SyncError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

// Prefer stable IDs; normalized-name fallback preserves records created by the legacy sender.
function findRecord<T extends { id: string; name: string }>(records: T[], incoming: { id?: string | undefined; name: string }): T | undefined {
  const byId = records.find((r) => r.id === incoming.id);
  const byName = records.filter((r) => normalize(r.name) === normalize(incoming.name));
  if (byName.length > 1 || (byId && byName.some((r) => r.id !== byId.id))) throw new SyncError(409, "Nome ou identificador ambíguo na rodada.");
  return byId ?? byName[0];
}

export function prepareSyncBatch(data: Data, payload: SyncPayload): { data: Data; contacts: SyncContacts } {
  const round = data.rounds.find((r) => r.id === payload.round_id);
  if (!round) throw new SyncError(404, "Rodada não encontrada.");
  const otherIds = new Set(data.rounds.filter((r) => r.id !== round.id).flatMap((r) => r.clients.map((c) => c.id)));
  const products = new Map(round.products.map((p) => [p.id, p]));
  const productIds = new Map<string, string>();
  for (const incoming of payload.products ?? []) {
    const previous = findRecord([...products.values()], incoming);
    const next: Product = { ...previous, id: previous?.id ?? incoming.id ?? crypto.randomUUID(), name: incoming.name, price: incoming.price === null ? null : Math.round(incoming.price * 100) / 100 };
    if (incoming.extra !== undefined) next.extra = incoming.extra;
    products.set(next.id, next);
    if (incoming.id) productIds.set(incoming.id, next.id);
  }
  const clients = new Map(round.clients.map((c) => [c.id, c]));
  const clientIds = new Map<string, string>();
  const clientNames = new Map<string, string>();
  for (const incoming of payload.clients) {
    if (incoming.id && otherIds.has(incoming.id)) throw new SyncError(409, "Identificador de cliente já utilizado em outra rodada.");
    const existing = findRecord([...clients.values()], incoming);
    const base: Client = existing ?? { id: incoming.id ?? crypto.randomUUID(), name: incoming.name, items: [], imposto: null, frete: null, outras: null, adicional: null, adicionalNota: "" };
    const items = new Map(base.items.map((i) => [i.id, i]));
    const incomingItemIds = new Set(incoming.items.map((i) => i.id).filter((v): v is string => Boolean(v)));
    const used = new Set<string>();
    for (const incomingItem of incoming.items) {
      const byId = incomingItem.productId ? products.get(productIds.get(incomingItem.productId) ?? incomingItem.productId) : undefined;
      const byName = incomingItem.productName ? [...products.values()].filter((p) => normalize(p.name) === normalize(incomingItem.productName ?? "")) : [];
      if (byName.length > 1 || (byId && byName.some((p) => p.id !== byId.id))) throw new SyncError(409, "Referência de produto ambígua.");
      const resolved = byId ?? byName[0];
      if (!resolved) throw new SyncError(422, "Produto não cadastrado na rodada.");
      const exact = incomingItem.id ? items.get(incomingItem.id) : undefined;
      const matches = [...items.values()].filter((i) => (!incomingItem.id || (!used.has(i.id) && !incomingItemIds.has(i.id))) && i.productId === resolved.id && i.type === incomingItem.type && Boolean(i.extra) === Boolean(incomingItem.extra));
      if (!exact && matches.length > 1) throw new SyncError(409, "Itens ambíguos: envie identificadores estáveis.");
      const previous = exact ?? matches[0];
      const next: Item = { ...previous, id: previous?.id ?? incomingItem.id ?? crypto.randomUUID(), productId: resolved.id, qty: incomingItem.qty, type: incomingItem.type, delivered: previous?.delivered ?? false };
      if (incomingItem.extra !== undefined) next.extra = incomingItem.extra;
      if (used.has(next.id)) throw new SyncError(409, "Itens duplicados para o mesmo produto.");
      used.add(next.id);
      items.set(next.id, next);
    }
    const updated: Client = { ...base, name: incoming.name, items: [...items.values()] };
    if (incoming.telefone?.trim()) updated.telefone = incoming.telefone.trim();
    for (const field of CONTACT_FIELDS) delete updated[field];
    delete updated.enviadoEm;
    clients.set(updated.id, updated);
    if (incoming.id) clientIds.set(incoming.id, updated.id);
    clientNames.set(normalize(incoming.name), updated.id);
  }
  const contacts: SyncContacts = payload.contacts.map((incoming) => {
    const clientId = incoming.client_id ? clientIds.get(incoming.client_id) : clientNames.get(normalize(incoming.client_name ?? ""));
    if (!clientId || (incoming.client_name && clientNames.get(normalize(incoming.client_name)) !== clientId)) throw new SyncError(400, "Contato sem cliente nesta sincronização.");
    const row: SyncContacts[number] = { client_id: clientId };
    for (const field of CONTACT_FIELDS) if (incoming[field] !== undefined) row[field] = incoming[field];
    return row;
  });
  if (new Set(contacts.map((c) => c.client_id)).size !== contacts.length) throw new SyncError(400, "Contatos duplicados.");
  return { data: { ...data, rounds: data.rounds.map((r) => r.id === round.id ? { ...r, products: [...products.values()], clients: [...clients.values()].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")) } : r) }, contacts };
}

export function prepareSync(data: Data, payload: SyncPayload): Data { return prepareSyncBatch(data, payload).data; }