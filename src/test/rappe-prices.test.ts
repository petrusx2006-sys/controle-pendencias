import { describe, it, expect } from "vitest";
import { seed } from "@/lib/store";

// Tabela do 1º RAPPE enviada pela organização
const RAPPE: [string, number][] = [
  ["Retatrutida 60mg", 260],
  ["Tirzepatida 60mg", 230.6],
  ["GHK-Cu 100mg", 106.3],
  ["Klow 80mg", 235],
  ["Glow 70mg", 220.7],
  ["NAD+ 1000mg", 150],
  ["Cagrilintide 10mg", 271],
  ["AOD-9604 10mg", 250],
  ["Semax 10mg", 132],
  ["Selank 10mg", 132],
  ["SLU-PP-332 10mg", 215],
  ["Wolverine (BPC157 + TB500) 20mg", 202.8],
  ["GH-Frag 15mg", 332],
  ["Lemon Bottle 10ml", 146],
  ["CBL514 40mg", 325],
  ["CJC-1295 + Ipamorelin 10mg", 210],
  ["KPV 10mg", 185],
  ["SS-31 50mg", 353],
  ["MOTS-C 40mg", 296],
  ["ARA-290 10mg", 160],
];

describe("tabela de preços da 1ª Compra Coletiva (1º RAPPE)", () => {
  const round = seed().rounds[0]!;

  it("contém exatamente os 20 produtos do RAPPE, cada um com o preço informado", () => {
    expect(round.products).toHaveLength(RAPPE.length);
    for (const [name, price] of RAPPE) {
      const p = round.products.find((x) => x.name === name);
      expect(p, name).toBeDefined();
      expect(p!.price, name).toBe(price);
    }
  });

  it("nenhum pedido fica com item sem preço", () => {
    const ids = new Set(round.products.map((p) => p.id));
    for (const c of round.clients) {
      for (const item of c.items) {
        expect(ids.has(item.productId), `${c.name} / ${item.productId}`).toBe(true);
      }
    }
  });
});
