import { describe, it, expect } from "vitest";
import { brl, chargeMessage, clientTotals, newClient, newRound, seed, splitContacts, type Product } from "@/lib/store";

const products: Product[] = [{ id: "p", name: "Produto", price: 100 }, { id: "e", name: "Extra", price: 50, extra: true }, { id: "s", name: "Sem preço", price: null }];
const client = { ...newClient("Pessoa"), frete: 30, adicional: 20, imposto: 99, items: [
  { id: "1", productId: "p", qty: 2, type: "M" as const, delivered: false },
  { id: "2", productId: "e", qty: 1, type: "L" as const, delivered: false, extra: true },
  { id: "3", productId: "s", qty: 1, type: "L" as const, delivered: false },
] };

describe("totais do pedido", () => {
  it("soma produtos, frete e extras sem aplicar classificação ou imposto antigos", () => {
    const total = clientTotals(client, products);
    expect(total).toMatchObject({ produtos: 200, extras: 50, adicionalTotal: 70, cobrancas: 100, total: 300, pendentes: 1 });
  });

  it("mantém os campos antigos salvos sem usá-los nos cálculos", () => {
    const data = { rounds: [{ ...newRound("Pedidos"), mixFee: 35, taxPerUnit: 10, pix: "chave-antiga", clients: [client] }] };
    const saved = splitContacts(data).blob.rounds[0]!;
    expect(saved).toMatchObject({ mixFee: 35, taxPerUnit: 10, pix: "chave-antiga" });
    expect(saved.clients[0]?.imposto).toBe(99);
    expect(saved.clients[0]?.items[0]?.type).toBe("M");
    expect(clientTotals(saved.clients[0]!, products).total).toBe(300);
  });

  it("inicia sem cadastros e sem taxa automática", () => {
    expect(seed()).toEqual({ rounds: [] });
    expect(newRound("Pedidos")).toEqual(expect.objectContaining({ products: [], clients: [] }));
    expect(newRound("Pedidos").mixFee).toBeUndefined();
  });
});

describe("mensagem de cobrança", () => {
  it("preserva frete e extras sem incluir chave, imposto ou classificação", () => {
    const message = chargeMessage(client, products);
    expect(message).toContain(`• Frete: ${brl(30)}`);
    expect(message).toContain(`• Extras: ${brl(70)}`);
    expect(message).not.toMatch(/pix|imposto|lote|mix/i);
  });

  it("mantém as opções de transportadora", () => {
    const message = chargeMessage({ ...client, shippingOptions: [{ id: "1", name: "PAC", price: 28 }, { id: "2", name: "Sedex", price: 42 }] }, products);
    expect(message).toContain(`[1] PAC — ${brl(28)}`);
    expect(message).toContain(`[2] Sedex — ${brl(42)}`);
    expect(message).not.toMatch(/pix|imposto|lote|mix/i);
  });
});
