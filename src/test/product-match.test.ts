import { describe, expect, it } from "vitest";
import { findMatchingProduct } from "@/lib/product-match";
import type { Product } from "@/lib/store";
const products: Product[] = [
  { id: "generic", name: "RETATRUTIDA 60mg", price: 191.9 },
  { id: "brand", name: "RITA 60mg (Retatrutida Marca China de Verdade)", price: 215 },
  { id: "15", name: "HGH (Hormônio do Crescimento) 15ui", price: 131.76 },
  { id: "36", name: "HGH (Hormônio do Crescimento) 36ui", price: 191.9 },
  { id: "tesa10", name: "TESAMORELIN 10mg", price: 163.14 },
  { id: "tesa20", name: "TESAMORELIN 20mg", price: 244.2 },
  { id: "cjc", name: "CJC-1295 + IPAMORELIN 10mg", price: 155.39 },
];
describe("correspondência com o catálogo", () => {
  it("distingue dosagem e marca", () => {
    expect(findMatchingProduct("reta 60mg", products)?.id).toBe("generic");
    expect(findMatchingProduct("RITA 60mg", products)?.id).toBe("brand");
    expect(findMatchingProduct("HGH 15UI", products)?.id).toBe("15");
    expect(findMatchingProduct("HGH 36UI", products)?.id).toBe("36");
    expect(findMatchingProduct("tesa 20mg", products)?.id).toBe("tesa20");
    expect(findMatchingProduct("CJC+IPAMORELIN 10MG", products)?.id).toBe("cjc");
  });
  it("não adivinha dosagens ou quantidades de caixas", () => {
    expect(findMatchingProduct("tesa", products)).toBeUndefined();
    expect(findMatchingProduct("tesa 5mg", products)).toBeUndefined();
    expect(findMatchingProduct("Box Mix 1 · RITA (retatrutida) · 60 mg · box com 10 (ampola)", products)).toBeUndefined();
  });
});
