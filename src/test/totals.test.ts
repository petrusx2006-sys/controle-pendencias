import { describe, it, expect } from "vitest";
import { brl, chargeMessage, clientTotals, newClient, type Product } from "@/lib/store";

const products: Product[] = [{ id: "a", name: "A", price: 100 }, { id: "b", name: "B", price: null }];

describe("totais do pedido", () => {
  it("(M) cobra R$35 por unidade, (L) não cobra, e soma taxas e adicional", () => {
    const c = { ...newClient("X"), frete: 10, adicional: 285, items: [
      { id: "1", productId: "a", qty: 2, type: "M" as const, delivered: false },
      { id: "2", productId: "a", qty: 1, type: "L" as const, delivered: false },
      { id: "3", productId: "b", qty: 1, type: "L" as const, delivered: false },
    ] };
    const t = clientTotals(c, products);
    expect(t.mix).toBe(70);
    expect(t.produtos).toBe(300);
    expect(t.pendentes).toBe(1);
    expect(t.total).toBe(665);
  });
});

describe("imposto por produto", () => {
  it("multiplica o valor por produto pelas unidades do cliente, (L) e (M)", () => {
    const c = { ...newClient("Y"), items: [
      { id: "1", productId: "a", qty: 2, type: "M" as const, delivered: false },
      { id: "2", productId: "a", qty: 1, type: "L" as const, delivered: false },
    ] };
    const t = clientTotals(c, products, 35, 12.5);
    expect(t.imposto).toBe(37.5);
    expect(t.total).toBe(300 + 70 + 37.5);
  });
});

describe("taxa de mix por compra", () => {
  it("1ª compra cobra R$ 17,50 e 2ª compra R$ 35 por unidade (M)", async () => {
    const { seed, roundMixFee, migrateMixFees } = await import("@/lib/store");
    const [first, second] = seed().rounds as [import("@/lib/store").Round, import("@/lib/store").Round];
    expect(roundMixFee(first)).toBe(17.5);
    expect(roundMixFee(second)).toBe(35);
    const old = { rounds: [{ ...first, mixFee: undefined }, { ...second, mixFee: undefined }] };
    expect(migrateMixFees(old).rounds.map(roundMixFee)).toEqual([17.5, 35]);
  });
});

describe("produtos extras", () => {
  it("extra pago soma separado dos produtos e entra no total", async () => {
    const { clientTotals, newClient } = await import("@/lib/store");
    const c = { ...newClient("X"), items: [
      { id: "a", productId: "p", qty: 1, type: "L" as const, delivered: false },
      { id: "b", productId: "e", qty: 2, type: "L" as const, delivered: false, extra: true },
    ] };
    const t = clientTotals(c, [{ id: "p", name: "P", price: 100 }, { id: "e", name: "E", price: 50, extra: true }], 35, 0);
    expect(t.produtos).toBe(100);
    expect(t.extras).toBe(100);
    expect(t.total).toBe(200);
  });
});

describe("imposto e cobranças separadas", () => {
  const ps: Product[] = [{ id: "p", name: "P", price: 100 }, { id: "e", name: "E", price: 50, extra: true }];
  const c = { ...newClient("Z"), frete: 30, adicional: 20, items: [
    { id: "1", productId: "p", qty: 2, type: "L" as const, delivered: false },
    { id: "2", productId: "e", qty: 3, type: "L" as const, delivered: false, extra: true },
  ] };

  it("imposto não é cobrado sobre produtos extras", () => {
    const t = clientTotals(c, ps, 35, 10);
    expect(t.unidades).toBe(2);
    expect(t.imposto).toBe(20);
  });

  it("valor adicional soma os extras e a conta separada é imposto + frete + adicional", () => {
    const t = clientTotals(c, ps, 35, 10);
    expect(t.adicionalTotal).toBe(170);
    expect(t.cobrancas).toBe(20 + 30 + 170);
    expect(t.total).toBe(200 + 220);
  });
});

describe("mensagem de cobrança", () => {
  const ps: Product[] = [{ id: "p", name: "P", price: 100 }, { id: "e", name: "E", price: 50, extra: true }];
  const c = { ...newClient("Ana"), frete: 30, items: [
    { id: "1", productId: "p", qty: 2, type: "M" as const, delivered: false },
    { id: "2", productId: "e", qty: 1, type: "L" as const, delivered: false, extra: true },
  ] };

  it("mantém o frete único e não mostra imposto nem Lote/Mix", () => {
    const m = chargeMessage(c, ps, "chave@pix");
    expect(m).toContain("• 2 × P\n");
    expect(m).toContain("• 1 × E — extra");
    expect(m).toContain(`• Frete: ${brl(30)}`);
    expect(m).toContain(`• Extras: ${brl(50)}`);
    expect(m).toContain(`Total: ${brl(80)}`);
    expect(m).toContain("Chave PIX: chave@pix");
    expect(m).not.toContain("Imposto");
    expect(m).not.toContain("Mix");
    expect(m).not.toContain("Lote");
  });

  it("numera as transportadoras com apenas o frete e mantém os extras separados", () => {
    const m = chargeMessage({ ...c, frete: null, shippingOptions: [
      { id: "pac", name: "PAC", price: 28 },
      { id: "sedex", name: "Sedex", price: 42 },
    ] }, ps, "chave@pix");
    expect(m).toContain(`Valor dos extras: ${brl(50)}`);
    expect(m.split("\n")).toContain(`[1] PAC — ${brl(28)}`);
    expect(m.split("\n")).toContain(`[2] Sedex — ${brl(42)}`);
    expect(m).not.toContain("Total a pagar:");
    expect(m).not.toContain("→");
    expect(m).toContain("informe o número da opção escolhida");
    expect(m).toContain("Chave PIX: chave@pix");
    expect(m).not.toContain("Imposto");
    expect(m).not.toContain("Mix");
    expect(m).not.toContain("Lote");
  });
});
