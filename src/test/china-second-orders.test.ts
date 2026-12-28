import { describe, expect, it } from "vitest";
import { CHINA_SECOND_ORDERS, CHINA_SECOND_PRODUCTS } from "@/lib/china-second-orders";
import { newRound, roundMixFee, clientTotals, newClient } from "@/lib/store";

describe("segunda compra China de Verdade", () => {
  it("transcreve 42 clientes com telefone, 68 linhas e 84 unidades", () => {
    expect(CHINA_SECOND_ORDERS).toHaveLength(42);
    expect(CHINA_SECOND_ORDERS.every(([, phone]) => /\(\d{2}\) \d{4,5}-\d{4}/.test(phone))).toBe(true);
    const items = CHINA_SECOND_ORDERS.flatMap(([, , order]) => order);
    expect(items).toHaveLength(68);
    expect(items.reduce((sum, [, qty]) => sum + qty, 0)).toBe(84);
    expect(CHINA_SECOND_ORDERS[0]).toEqual(["Adriana Rodrigues dos Santos", "(21) 99240-7831", [["china2-p1", 2, "M"], ["china2-p2", 2, "M"]]]);
  });
  it("mantém os 18 produtos sem preço até receber a tabela", () => {
    expect(CHINA_SECOND_PRODUCTS).toHaveLength(18);
    expect(CHINA_SECOND_PRODUCTS.every(([, , price]) => price === null)).toBe(true);
    const ids = new Set(CHINA_SECOND_PRODUCTS.map(([id]) => id));
    for (const [, , items] of CHINA_SECOND_ORDERS) for (const [id] of items) expect(ids.has(id)).toBe(true);
  });
  it("nova compra não herda produtos ou preços de compras anteriores", () => {
    expect(newRound("Nova compra").products).toEqual([]);
  });
  it("nova compra não cobra mix até o organizador definir", () => {
    const round = newRound("Nova compra");
    expect(roundMixFee(round)).toBe(0);
    const client = { ...newClient("Teste"), items: [{ id: "i", productId: "p", qty: 2, type: "M" as const, delivered: false }] };
    expect(clientTotals(client, [{ id: "p", name: "P", price: 100 }], roundMixFee(round)).mix).toBe(0);
  });
});