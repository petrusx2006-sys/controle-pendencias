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
  await savePanel(initial(), []);
  const clients = state.rounds[0]!.clients;
  expect(clients).toHaveLength(2);
  const saved = clients[0]!;
  expect(saved.online?.unread).toBe(true);
  expect(saved.paymentStatus).toBe("pending");
  expect(saved.orderDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(saved).not.toHaveProperty("cpf");
  expect(contacts.get(saved.id)).toMatchObject({ cpf: first.delivery.cpf, rua: delivery.rua });
  expect(clientTotals(saved, []).total).toBe(260.09);
  await savePanel(initial(), [saved.id]);
  expect(state.rounds[0]!.clients).toHaveLength(1);
});
