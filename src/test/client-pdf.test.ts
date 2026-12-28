import { describe, expect, it } from "vitest";
import { jsPDF } from "jspdf";
import { clientPdfData, createClientPdf, layoutClientCards } from "../lib/client-pdf";
import { newClient } from "../lib/store";

describe("exportação das fichas", () => {
  it("inclui nome completo, CPF, endereço completo e produtos com quantidade", () => {
    const client = { ...newClient("Cícera"), cpf: "12345678900", rua: "Rua São João", numero: "42A", bairro: "Centro", cidade: "Manaus", estado: "AM", cep: "69000-000", imposto: 100,
      items: [{ id: "i", productId: "p", qty: 2, type: "M" as const, delivered: true }] };
    expect(clientPdfData([client], [{ id: "p", name: "Produto 60mg", price: 260 }])).toEqual([{
      name: "Cícera", address: "Nome completo: —\nCPF: 12345678900\nRua: Rua São João\nNúmero: 42A\nBairro: Centro\nComplemento: —\nCidade: Manaus\nEstado: AM\nCEP: 69000-000",
      products: [{ name: "Produto 60mg", quantity: 2 }],
    }]);
  });
  it("gera um arquivo PDF não vazio", async () => {
    const blob = createClientPdf([newClient("Ana")], []);
    expect(blob.type).toBe("application/pdf");
    expect(blob.size).toBeGreaterThan(500);
  });
  it("coloca duas fichas por página", () => {
    const few = [1, 2, 3].map((n) => ({ name: `C${n}`, address: "Rua A, 1", products: [{ name: "P", quantity: 1 }] }));
    expect(layoutClientCards(new jsPDF({ unit: "mm", format: "a4" }), few).map((c) => c.page)).toEqual([0, 0, 1]);
  });
});