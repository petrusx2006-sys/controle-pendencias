import { describe, expect, it } from "vitest";
import { jsPDF } from "jspdf";
import { clientPdfData, createClientPdf, layoutClientCards } from "../lib/client-pdf";
import { newClient } from "../lib/store";

describe("exportação das fichas", () => {
  it("inclui nome completo, CPF, endereço completo e produtos com quantidade", () => {
    const client = { ...newClient("Cícera"), cpf: "12345678900", rua: "Rua São João", numero: "42A", bairro: "Centro", cidade: "Manaus", estado: "AM", cep: "69000-000", imposto: 100,
      items: [{ id: "i", productId: "p", qty: 2, type: "M" as const, delivered: true }] };
    expect(clientPdfData([client], [{ id: "p", name: "Produto 60mg", price: 260 }])).toEqual([{
      name: "Cícera", address: "Nome completo: Cícera\nCPF: 12345678900\nRua: Rua São João\nNúmero: 42A\nBairro: Centro\nComplemento: —\nCidade: Manaus\nEstado: AM\nCEP: 69000-000",
      products: [{ name: "Produto 60mg", quantity: 2 }],
    }]);
  });
  it("gera um arquivo PDF não vazio", async () => {
    const blob = createClientPdf([newClient("Ana")], []);
    expect(blob.type).toBe("application/pdf");
    expect(blob.size).toBeGreaterThan(500);
  });
  it("coloca quatro fichas por página no formato do modelo", () => {
    const few = [1, 2, 3, 4, 5].map((n) => ({ name: `C${n}`, address: "Nome completo: Cliente", products: [{ name: "Produto", quantity: 1 }] }));
    const cards = layoutClientCards(new jsPDF({ unit: "pt", format: "a4" }), few);
    expect(cards.map((c) => c.page)).toEqual([0, 0, 0, 0, 1]);
    expect(cards.map((c) => c.y)).toEqual([43, 238, 433, 628, 43]);
    expect(cards.every((c) => c.h === 187)).toBe(true);
  });

  it("continua fichas longas sem perder produtos ou dados do endereço", () => {
    const address = ["Nome completo: Pessoa Fictícia", "CPF: 00000000000", `Rua: ${"Rua Grande ".repeat(40)} FIMDARUA`, "Número: 123", "CEP: 00000-000"].join("\n");
    const products = Array.from({ length: 35 }, (_, i) => ({ name: `ProdutoTeste${String(i).padStart(2, "0")}`, quantity: i + 1 }));
    const cards = layoutClientCards(new jsPDF({ unit: "pt", format: "a4" }), [{ name: "Pessoa Fictícia", address, products }]);
    expect(cards.length).toBeGreaterThan(1);
    expect(cards[0]!.continued).toBe(false);
    expect(cards.slice(1).every((card) => card.continued && card.number === 1)).toBe(true);
    const addressText = cards.flatMap((card) => card.address.map((line) => line.text)).join(" ");
    expect(addressText).toContain("FIMDARUA");
    expect(addressText).toContain("00000-000");
    const productText = cards.flatMap((card) => card.products).join(" ");
    for (const product of products) expect(productText).toContain(product.name);
  });
  it("mantém as linhas de cada produto juntas quando cabem em uma ficha", () => {
    const products = Array.from({ length: 12 }, (_, i) => ({
      name: `Produto ${i + 1} com descrição longa para quebrar em duas linhas`, quantity: i + 1,
    }));
    const cards = layoutClientCards(new jsPDF({ unit: "pt", format: "a4" }), [{
      name: "Pessoa Fictícia", address: "Nome completo: Pessoa Fictícia", products,
    }]);
    expect(cards.length).toBeGreaterThan(1);
    for (const card of cards) expect(card.products[0]).toMatch(/^\d+ × /);
    const startLines = cards.flatMap((card) => card.products).filter((line) => /^\d+ × /.test(line));
    expect(startLines).toHaveLength(products.length);
  });

});
