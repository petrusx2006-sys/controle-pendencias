import { describe, it, expect } from "vitest";
import { SECOND_PRODUCTS, SECOND_ORDERS } from "@/lib/second-round";
import { seed, importSecondRound } from "@/lib/store";

describe("2ª Compra Coletiva", () => {
  it("tem 43 clientes e 120 unidades, 40 do tipo Mix", () => {
    expect(SECOND_ORDERS.length).toBe(43);
    const items = SECOND_ORDERS.flatMap(([, i]) => i);
    expect(items.reduce((a, i) => a + i[1], 0)).toBe(120);
    expect(items.filter((i) => i[2] === "M").reduce((a, i) => a + i[1], 0)).toBe(40);
  });

  it("todo item pedido existe na tabela da 2ª compra", () => {
    const ids = new Set(SECOND_PRODUCTS.map((p) => p[0]));
    for (const [, items] of SECOND_ORDERS) for (const [id] of items) expect(ids.has(id)).toBe(true);
  });

  it("não duplica a 2ª compra ao importar de novo", () => {
    const d = importSecondRound(importSecondRound(seed()));
    expect(d.rounds.filter((r) => r.name === "2ª Compra Coletiva").length).toBe(1);
  });

  it("respeita exclusão da 2ª compra pelo usuário", () => {
    const d = seed();
    const removed = { ...d, rounds: d.rounds.filter((r) => r.name !== "2ª Compra Coletiva") };
    expect(importSecondRound(removed).rounds.some((r) => r.name === "2ª Compra Coletiva")).toBe(false);
  });
});
