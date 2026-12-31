import { expect, it } from "vitest";
import { syncAllStockDeliveries } from "@/lib/stock-delivery";
import { orderStatus } from "@/lib/order-overview";
import type { Data } from "@/lib/store";

it("reconhece liberações anteriores sem alterar o estoque nem os itens marcados manualmente", () => {
  const state: Data = {
    rounds: [
      {
        id: "r",
        name: "Pedidos",
        products: [],
        clients: [
          {
            id: "c",
            name: "Cliente",
            items: [
              { id: "a", productId: "a", qty: 1, delivered: false },
              { id: "b", productId: "b", qty: 2, delivered: true },
              { id: "m", productId: "m", qty: 1, delivered: true },
            ],
          },
        ],
      },
    ],
    inventory: {
      balances: { a: 2 },
      releases: { c: { a: 1, b: 1 } },
      movements: [],
      operations: [],
    },
  };
  const result = syncAllStockDeliveries(state);
  const c = result.rounds[0]!.clients[0]!;
  expect(c.items.map((i) => i.delivered)).toEqual([true, false, true]);
  expect(orderStatus(c)).toBe("pendentes");
  expect(result.inventory).toEqual(state.inventory);
  expect(state.rounds[0]!.clients[0]!.items.map((i) => i.delivered)).toEqual([false, true, true]);
});
