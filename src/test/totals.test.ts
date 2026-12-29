import { describe, it, expect } from "vitest";
import { brl, chargeMessage, clientTotals, newClient, newRound, seed, splitContacts, type Product } from "@/lib/store";

const products: Product[] = [{ id: "p", name: "Produto", price: 100 }, { id: "e", name: "Outro produto", price: 50, extra: true }, { id: "s", name: "Sem preço", price: null }];
const client = { ...newClient("Pessoa"), frete: 30, adicional: 20, outras: 10, imposto: 99, shippingOptions: [{ id: "x", name: "Empresa", price: 25 }], items: [
  { id: "1", productId: "p", qty: 2, type: "M" as const, delivered: false },
  { id: "2", productId: "e", qty: 1, type: "L" as const, delivered: false, extra: true },
  { id: "3", productId: "s", qty: 1, delivered: false },
] };

describe("totais do pedido", () => {
  it("soma apenas produtos, sem frete, adicionais ou classificações antigas", () => {
    expect(clientTotals(client, products)).toMatchObject({ produtos: 250, total: 250, pendentes: 1 });
  });

  it("preserva dados antigos guardados sem usá-los nos cálculos", () => {
    const data = { rounds: [{ ...newRound("Pedidos"), mixFee: 35, taxPerUnit: 10, pix: "antiga", clients: [client] }] };
    const saved = splitContacts(data).blob.rounds[0]!;
    expect(saved).toMatchObject({ mixFee: 35, taxPerUnit: 10, pix: "antiga" });
    expect(saved.clients[0]).toMatchObject({ imposto: 99, frete: 30, adicional: 20, shippingOptions: [{ id: "x", price: 25 }] });
    expect(clientTotals(saved.clients[0]!, products).total).toBe(250);
  });

  it("inicia sem cadastros", () => {
    expect(seed()).toEqual({ rounds: [] });
    expect(newRound("Pedidos")).toEqual(expect.objectContaining({ products: [], clients: [] }));
  });
});

describe("mensagem de cobrança", () => {
  it("apresenta o total dos produtos quando todos têm preço", () => {
    const message = chargeMessage({ ...client, items: client.items.slice(0, 2) }, products);
    expect(message).toContain(`Total: ${brl(250)}`);
    expect(message).not.toMatch(/frete|transportadora|adicional|extras|pix|imposto|lote|mix/i);
  });

  it("não informa total final quando algum produto está sem preço", () => {
    const message = chargeMessage(client, products);
    expect(message).toContain("Há produtos com preço a definir.");
    expect(message).not.toContain("Total:");
  });
});
