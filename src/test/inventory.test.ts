import { beforeEach, expect, it, vi } from "vitest";
import type { Data } from "@/lib/store";
import { changeInventory } from "@/lib/inventory.server";
import { inventoryAction } from "@/lib/inventory";
const db = vi.hoisted(() => ({ snapshot: vi.fn(), commit: vi.fn() }));
vi.mock("@/lib/orders.server", () => db);
let state: Data;
let version = 0;
const requestId = () => crypto.randomUUID();
beforeEach(() => {
  state = {
    rounds: [
      {
        id: "r",
        name: "Pedidos",
        products: [
          { id: "a", name: "Produto A", price: 1 },
          { id: "b", name: "Produto B", price: 2 },
        ],
        clients: [
          {
            id: "c",
            name: "Cliente",
            items: [
              { id: "i", productId: "a", qty: 10, delivered: false },
              { id: "j", productId: "b", qty: 4, delivered: false },
            ],
          },
        ],
      },
    ],
  };
  version = 0;
  db.snapshot.mockImplementation(async () => ({
    state: structuredClone(state),
    version: String(version),
  }));
  db.commit.mockImplementation(async (next: Data, old: string) => {
    if (old !== String(version)) return false;
    state = structuredClone(next);
    version++;
    return true;
  });
});
it("registra entradas, liberação parcial, repetição, devolução e autoria", async () => {
  await changeInventory(
    { kind: "adjustment", requestId: requestId(), productId: "a", delta: 20 },
    "Ana",
  );
  await changeInventory(
    { kind: "adjustment", requestId: requestId(), productId: "b", delta: 5 },
    "Ana",
  );
  const op = {
    kind: "release" as const,
    requestId: requestId(),
    clientId: "c",
    lines: [
      { itemId: "i", qty: 6 },
      { itemId: "j", qty: 2 },
    ],
  };
  await changeInventory(op, "Bruno");
  await changeInventory(op, "Bruno");
  expect(state.inventory?.balances).toEqual({ a: 14, b: 3 });
  expect(state.inventory?.releases["c"]).toEqual({ i: 6, j: 2 });
  expect(state.rounds[0]!.clients[0]!.items[0]!.delivered).toBe(false);
  expect(state.rounds[0]!.clients[0]!.history?.[0]).toMatchObject({
    author: "Bruno",
    action: expect.stringContaining("6 × Produto A"),
  });
  await changeInventory(
    {
      kind: "return",
      requestId: requestId(),
      clientId: "c",
      itemId: "i",
      qty: 2,
      reason: "Correção de envio",
    },
    "Clara",
  );
  expect(state.inventory?.balances["a"]).toBe(16);
  expect(state.inventory?.releases["c"]?.["i"]).toBe(4);
  expect(state.inventory?.movements[0]).toMatchObject({
    delta: 2,
    author: "Clara",
    reason: "Correção de envio",
  });
});
it("rejeita operação inteira ao faltar estoque, quantidades excessivas ou dados inválidos", async () => {
  await changeInventory(
    { kind: "adjustment", requestId: requestId(), productId: "a", delta: 8 },
    "Ana",
  );
  const before = structuredClone(state);
  await expect(
    changeInventory(
      {
        kind: "release",
        requestId: requestId(),
        clientId: "c",
        lines: [
          { itemId: "i", qty: 2 },
          { itemId: "j", qty: 1 },
        ],
      },
      "Ana",
    ),
  ).rejects.toThrow("Estoque insuficiente");
  expect(state).toEqual(before);
  await expect(
    changeInventory(
      { kind: "adjustment", requestId: requestId(), productId: "a", delta: -9 },
      "Ana",
    ),
  ).rejects.toThrow("Estoque insuficiente");
  await expect(
    changeInventory(
      { kind: "release", requestId: requestId(), clientId: "c", lines: [{ itemId: "i", qty: 11 }] },
      "Ana",
    ),
  ).rejects.toThrow("ultrapassa");
  expect(
    inventoryAction.safeParse({
      kind: "release",
      requestId: requestId(),
      clientId: "c",
      lines: [{ itemId: "i", qty: 1.5 }],
    }).success,
  ).toBe(false);
});
it("em concorrência, não libera mais que o saldo disponível", async () => {
  await changeInventory(
    { kind: "adjustment", requestId: requestId(), productId: "a", delta: 5 },
    "Ana",
  );
  const result = await Promise.allSettled(
    [3, 3].map((qty) =>
      changeInventory(
        { kind: "release", requestId: requestId(), clientId: "c", lines: [{ itemId: "i", qty }] },
        "Bruno",
      ),
    ),
  );
  expect(result.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(state.inventory?.balances["a"]).toBe(2);
  expect(state.inventory?.releases["c"]?.["i"]).toBe(3);
});

it("marca como entregue somente ao liberar toda a quantidade e desfaz ao devolver", async () => {
  await changeInventory(
    { kind: "adjustment", requestId: requestId(), productId: "a", delta: 10 },
    "Ana",
  );
  await changeInventory(
    { kind: "release", requestId: requestId(), clientId: "c", lines: [{ itemId: "i", qty: 9 }] },
    "Ana",
  );
  expect(state.rounds[0]!.clients[0]!.items[0]!.delivered).toBe(false);
  await changeInventory(
    { kind: "release", requestId: requestId(), clientId: "c", lines: [{ itemId: "i", qty: 1 }] },
    "Ana",
  );
  expect(state.rounds[0]!.clients[0]!.items[0]!.delivered).toBe(true);
  expect(state.rounds[0]!.clients[0]!.items[1]!.delivered).toBe(false);
  await changeInventory(
    { kind: "adjustment", requestId: requestId(), productId: "b", delta: 4 },
    "Ana",
  );
  await changeInventory(
    { kind: "release", requestId: requestId(), clientId: "c", lines: [{ itemId: "j", qty: 4 }] },
    "Ana",
  );
  expect(state.rounds[0]!.clients[0]!.items.every((item) => item.delivered)).toBe(true);
  expect(state.rounds[0]!.clients[0]!.deliveredAt).toBeTruthy();
  await changeInventory(
    {
      kind: "return",
      requestId: requestId(),
      clientId: "c",
      itemId: "i",
      qty: 1,
      reason: "Erro de separação",
    },
    "Ana",
  );
  expect(state.rounds[0]!.clients[0]!.items[0]!.delivered).toBe(false);
  expect(state.inventory?.releases["c"]?.["i"]).toBe(9);
  expect(state.rounds[0]!.clients[0]!.deliveredAt).toBeUndefined();
});
