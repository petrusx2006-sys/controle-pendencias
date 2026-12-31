import { changeSet } from "@/lib/order-history";
import { beforeEach, expect, it, vi } from "vitest";
import { receiveOrder, savePanel } from "@/lib/orders.server";
import { catalog, checkoutSchema, quote, type Group } from "@/lib/shop";
import { clientTotals, type Data } from "@/lib/store";

const db = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: db }));
const products = [
  { id: "a", name: "Azul", price: 10.01, boxPrice: 100.05 },
  { id: "b", name: "Verde", price: 20, boxPrice: 200 },
  { id: "s", name: "Caneta", price: 30 },
];
const offers = catalog(products);
const groups: Group[] = [
  { kind: "box", rows: [{ id: "a", qty: 10 }] },
  {
    kind: "mix",
    rows: [
      { id: "a", qty: 4 },
      { id: "b", qty: 6 },
    ],
  },
];
const delivery = {
  nome_completo: "Cliente Teste",
  cpf: "52998224725",
  telefone: "11999991111",
  email: "teste@example.org",
  complemento: "",
  cep: "01001000",
  estado: "sp",
  rua: "Rua Exemplo",
  numero: "10",
  bairro: "Centro",
  cidade: "São Paulo",
};
const order = () =>
  checkoutSchema.parse({
    requestId: crypto.randomUUID(),
    delivery,
    groups,
    expected: quote(groups, offers).expected,
  });
const initial = (): Data => ({
  orderPhone: "11999992222",
  rounds: [{ id: "r", name: "Pedidos", products, clients: [] }],
});
let state: Data;
let version: string;
const contacts = new Map<string, unknown>();
beforeEach(() => {
  state = initial();
  version = new Date().toISOString();
  contacts.clear();
  db.from.mockImplementation((table: string) =>
    table === "client_contacts"
      ? {
          insert: async (row: { client_id: string }) => {
            contacts.set(row.client_id, row);
            return { error: null };
          },
          delete: () => ({ eq: async (_: string, id: string) => contacts.delete(id) }),
        }
      : {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { data: state, updated_at: version } }),
            }),
          }),
          update: (payload: { data: Data; updated_at: string }) => ({
            eq: () => ({
              eq: (_: string, old: string) => ({
                select: async () => {
                  if (old !== version) return { data: [] };
                  state = payload.data;
                  version = payload.updated_at;
                  return { data: [{ id: "main" }] };
                },
              }),
            }),
          }),
        },
  );
});

it("recusa boxes inválidos, unidades avulsas indevidas e adulteração de preços", async () => {
  for (const group of [
    { kind: "box", rows: [{ id: "a", qty: 9 }] },
    { kind: "single", rows: [{ id: "a", qty: 1 }] },
    {
      kind: "mix",
      rows: [
        { id: "a", qty: 9 },
        { id: "s", qty: 1 },
      ],
    },
    {
      kind: "mix",
      rows: [
        { id: "a", qty: 9 },
        { id: "b", qty: 2 },
      ],
    },
    {
      kind: "mix",
      rows: [
        { id: "a", qty: 8 },
        { id: "b", qty: 1 },
      ],
    },
    {
      kind: "mix",
      rows: [
        { id: "a", qty: 5 },
        { id: "a", qty: 5 },
      ],
    },
    { kind: "box", rows: [{ id: "missing", qty: 10 }] },
  ] satisfies Group[]) {
    expect(await receiveOrder({ ...order(), groups: [group] })).toHaveProperty("error");
  }
  expect(await receiveOrder({ ...order(), expected: "1" })).toHaveProperty("error");
  const before = order();
  state.rounds[0]!.products = products.map((p) => ({ ...p, price: 2 }));
  expect(await receiveOrder(before)).toHaveProperty("error");
  state.orderPhone = "";
  expect(await receiveOrder(order())).toHaveProperty("error");
  expect(contacts.size).toBe(0);
  expect(state.rounds[0]!.clients).toHaveLength(0);
});

it("salva pedidos simultâneos uma vez por envio e protege a ficha durante uma edição do painel", async () => {
  const first = order();
  const [a, b, c] = await Promise.all([
    receiveOrder(first),
    receiveOrder(first),
    receiveOrder(order()),
  ]);
  expect(a).toHaveProperty("code");
  expect(b).toEqual(a);
  expect(
    await receiveOrder({ ...first, delivery: { ...first.delivery, numero: "22" } }),
  ).toHaveProperty("error");
  expect(c).toHaveProperty("code");
  expect(c).not.toEqual(a);
  expect(contacts.size).toBe(2);
  await savePanel(initial(), [], { settings: false, edits: [] }, "Ana");
  const clients = state.rounds[0]!.clients;
  expect(clients).toHaveLength(2);
  const saved = clients[0]!;
  expect(saved.online?.unread).toBe(true);
  expect(saved.paymentStatus).toBe("pending");
  expect(saved.orderDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(saved).not.toHaveProperty("cpf");
  expect(contacts.get(saved.id)).toMatchObject({ cpf: first.delivery.cpf, rua: delivery.rua });
  expect(clientTotals(saved, []).total).toBe(260.09);
  await savePanel(
    initial(),
    [saved.id],
    { settings: false, edits: [{ id: saved.id, revision: saved.history![0]!.id }] },
    "Ana",
  );
  expect(state.rounds[0]!.clients).toHaveLength(1);
});

it("preserva o autor e a hora do servidor, inclusive com edições simultâneas", async () => {
  const created = initial();
  created.rounds[0]!.clients = [
    { id: "1", name: "Um", items: [] },
    { id: "2", name: "Dois", items: [] },
  ];
  await savePanel(created, [], changeSet(state, created, []), "Ana");
  const base = structuredClone(state);
  const a = structuredClone(state);
  const b = structuredClone(state);
  const first = a.rounds[0]!.clients[0]!;
  first.paymentStatus = "confirmed";
  first.history![0]!.author = "Invasor";
  first.cpf = "exemplo";
  b.rounds[0]!.clients[1]!.trackingCode = "codigo";
  const results = await Promise.all([
    savePanel(a, [], changeSet(base, a, []), "Bruno"),
    savePanel(b, [], changeSet(base, b, []), "Clara"),
  ]);
  expect(results.every((r) => !r.conflict)).toBe(true);
  const [one, two] = state.rounds[0]!.clients;
  expect(one?.paymentStatus).toBe("confirmed");
  expect(one?.history?.map((e) => e.author)).toEqual(["Bruno", "Ana"]);
  expect(one?.history?.[0]?.action).toBe("pagamento");
  expect(one).not.toHaveProperty("cpf");
  expect(two?.trackingCode).toBe("codigo");
  expect(two?.history?.map((e) => e.author)).toEqual(["Clara", "Ana"]);
  expect(JSON.stringify(two?.history)).not.toContain("codigo");
  expect((await savePanel(a, [], changeSet(base, a, []), "Clara")).conflict).toBe(true);
  expect(
    (await savePanel(initial(), ["1"], changeSet(base, initial(), ["1"]), "Clara")).conflict,
  ).toBe(true);
  expect(state.rounds[0]!.clients).toHaveLength(2);
  const copy = structuredClone(state);
  copy.rounds[0]!.clients[0]!.history = [];
  expect(changeSet(state, copy, []).edits).toEqual([]);
  await savePanel(copy, [], { edits: [], settings: true }, "Teste");
  expect(state.rounds[0]!.clients[0]!.history).toEqual(one!.history);
});

it("protege o estoque contra abas antigas e impede reduzir itens já liberados", async () => {
  state.rounds[0]!.clients = [
    { id: "c", name: "Cliente", items: [{ id: "i", productId: "a", qty: 10, delivered: false }] },
  ];
  state.inventory = {
    balances: { a: 4 },
    releases: { c: { i: 6 } },
    movements: [],
    operations: [],
  };
  const base = structuredClone(state);
  const old = structuredClone(state);
  old.inventory!.balances["a"] = 999;
  old.rounds[0]!.products[0]!.name = "Atualizado";
  await savePanel(old, [], changeSet(base, old, []), "Ana");
  expect(state.inventory?.balances["a"]).toBe(4);
  const edited = structuredClone(state);
  edited.rounds[0]!.clients[0]!.items[0]!.qty = 5;
  expect((await savePanel(edited, [], changeSet(state, edited, []), "Ana")).conflict).toBe(true);
  expect(state.rounds[0]!.clients[0]!.items[0]!.qty).toBe(10);
});

it("impede marcar manualmente como entregue um item parcialmente liberado", async () => {
  state.rounds[0]!.clients = [
    { id: "c", name: "Cliente", items: [{ id: "i", productId: "a", qty: 2, delivered: false }] },
  ];
  state.inventory = {
    balances: { a: 1 },
    releases: { c: { i: 1 } },
    movements: [],
    operations: [],
  };
  const edited = structuredClone(state);
  edited.rounds[0]!.clients[0]!.items[0]!.delivered = true;
  await savePanel(edited, [], changeSet(state, edited, []), "Ana");
  expect(state.rounds[0]!.clients[0]!.items[0]!.delivered).toBe(false);
});

it("guarda a limpeza da ficha e remove dados do cliente do estoque sem mudar o saldo", async () => {
  state.rounds[0]!.clients = [
    { id: "c", name: "Cliente", items: [{ id: "i", productId: "a", qty: 2, delivered: false }] },
  ];
  state.inventory = {
    balances: { a: 5 },
    releases: { c: { i: 1 } },
    movements: [
      {
        id: "m",
        at: "2026-01-01",
        author: "Ana",
        productId: "a",
        productName: "Azul",
        delta: -1,
        kind: "release",
        clientId: "c",
        clientName: "Cliente",
      },
    ],
    operations: [],
  };
  const before = structuredClone(state);
  const local = structuredClone(state);
  local.rounds[0]!.clients = [];
  const result = await savePanel(local, ["c"], changeSet(before, local, ["c"]), "Ana");
  expect(result.conflict).toBe(false);
  expect(state.rounds[0]!.clients).toEqual([]);
  expect(state.pendingClientCleanup).toEqual(["c"]);
  expect(state.inventory?.balances["a"]).toBe(5);
  expect(state.inventory?.releases["c"]).toBeUndefined();
  expect(state.inventory?.movements).toEqual([]);
});
