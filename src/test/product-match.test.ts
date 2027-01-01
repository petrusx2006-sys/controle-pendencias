import { describe, expect, it } from "vitest";
import {
  findMatchingProduct,
  findProductCandidates,
  productAliasKey,
  rememberProductAliases,
} from "@/lib/product-match";
import type { Product } from "@/lib/store";
const products: Product[] = [
  { id: "generic", name: "RETATRUTIDA 60mg", price: 191.9 },
  { id: "brand", name: "RITA 60mg (Retatrutida Marca China de Verdade)", price: 215 },
  { id: "15", name: "HGH (Hormônio do Crescimento) 15ui", price: 131.76 },
  { id: "36", name: "HGH (Hormônio do Crescimento) 36ui", price: 191.9 },
  { id: "tesa10", name: "TESAMORELIN 10mg", price: 163.14 },
  { id: "tesa20", name: "TESAMORELIN 20mg", price: 244.2 },
  { id: "tirze20", name: "TIRZEPATIDA 20mg", price: 112.2 },
  { id: "tirze60", name: "TIRZEPATIDA 60mg", price: 174.6 },
  { id: "bpc", name: "BPC-157 10mg", price: 100.48 },
  { id: "klow", name: "KLOW 80mg", price: 173.59 },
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
  it("relaciona abreviações e erros conhecidos aos nomes corretos", () => {
    expect(findMatchingProduct("tirze 60 mg", products)?.id).toBe("tirze60");
    expect(findMatchingProduct("RETATRUTIDE 60MG", products)?.id).toBe("generic");
    expect(findMatchingProduct("BCP 157 10mg", products)?.id).toBe("bpc");
    expect(findMatchingProduct("Klow 80mg", products)?.id).toBe("klow");
    expect(findMatchingProduct("Box Mix 1 · Retatrutida · 60 mg (ampola)", products)?.id).toBe(
      "generic",
    );
    expect(
      findMatchingProduct("Box Mix 1 · RITA (retatrutida) · 60 mg (ampola)", products)?.id,
    ).toBe("brand");
  });
  it("sugere opções sem escolher uma dosagem desconhecida", () => {
    expect(findProductCandidates("tesa", products).map((p) => p.id)).toEqual(["tesa10", "tesa20"]);
    expect(findProductCandidates("tirze", products).map((p) => p.id)).toEqual([
      "tirze20",
      "tirze60",
    ]);
    expect(findMatchingProduct("BCP 157", products)).toBeUndefined();
    expect(findProductCandidates("BCP 157", products).map((p) => p.id)).toEqual(["bpc"]);
    expect(findMatchingProduct("reta 60mg marca desconhecida", products)).toBeUndefined();
  });
  it("reutiliza uma associação confirmada somente para o nome completo e a dosagem informada", () => {
    const product = products[0]!;
    const key = productAliasKey("nome escolhido 60mg", product)!;
    const learned = rememberProductAliases(
      {},
      [
        { name: "nome escolhido 60mg", productId: product.id, learnAlias: true },
        { name: "incerto", productId: product.id, learnAlias: true },
        { name: "não confirmado 60mg", productId: product.id },
      ],
      products,
    );
    expect(learned).toEqual({ [key]: { productId: product.id, productName: "retatrutida 60mg" } });
    expect(findMatchingProduct("NOME ESCOLHIDO 60 mg", products, learned)?.id).toBe("generic");
    expect(findMatchingProduct("nome escolhido 20mg", products, learned)).toBeUndefined();
    expect(productAliasKey("nome escolhido", product)).toBeUndefined();
    expect(productAliasKey("nome escolhido 20mg", product)).toBeUndefined();
    expect(productAliasKey("nome escolhido 60mg box com 10", product)).toBeUndefined();
    expect(
      findMatchingProduct("nome escolhido 60mg", [{ ...product, archived: true }], learned),
    ).toBeUndefined();
    expect(
      findMatchingProduct(
        "nome escolhido 60mg",
        [{ ...product, name: "Outro produto 60mg" }],
        learned,
      ),
    ).toBeUndefined();
  });
  it("não adivinha dosagens ou quantidades de caixas", () => {
    expect(findMatchingProduct("tesa", products)).toBeUndefined();
    expect(findMatchingProduct("tesa 5mg", products)).toBeUndefined();
    expect(
      findMatchingProduct("Box Mix 1 · RITA (retatrutida) · 60 mg · box com 10 (ampola)", products),
    ).toBeUndefined();
  });
});

it("reconhece BB como BPC157 + TB500 20mg com ou sem dose e evita escolhas ambíguas", () => {
  const combo: Product = { id: "combo", name: "BPC157 + TB500 20mg", price: 10 };
  const other: Product = { id: "other", name: "BPC157 + TB500 10mg", price: 9 };
  expect(findMatchingProduct("BB", [...products, combo, other])?.id).toBe("combo");
  expect(findMatchingProduct("bb 20 mg", [...products, combo])?.id).toBe("combo");
  expect(findMatchingProduct("bb 10mg", [...products, combo, other])).toBeUndefined();
  expect(findMatchingProduct("BB", [...products, { ...combo, archived: true }])).toBeUndefined();
  expect(findMatchingProduct("BB", [combo, { ...combo, id: "duplicate" }])).toBeUndefined();
  expect(findMatchingProduct("BB box com 10", [combo])).toBeUndefined();
});

it("reconhece água e água bac como água bacteriostática, respeitando o volume", () => {
  const water: Product = { id: "water3", name: "Água Bacteriostática 3ml", price: 10 };
  const other: Product = { id: "peptide", name: "Águas para peptídeos", price: 5 };
  const generic: Product = { id: "genericwater", name: "Água", price: 5 };
  const larger: Product = { id: "water10", name: "Água Bacteriostática 10ml", price: 15 };
  expect(findMatchingProduct("água", [other, water])?.id).toBe("water3");
  expect(findMatchingProduct("agua bac", [generic, water])?.id).toBe("water3");
  expect(findMatchingProduct("ÁGUA BAC 3 ML", [other, water, larger])?.id).toBe("water3");
  expect(findMatchingProduct("água", [water, larger])).toBeUndefined();
  expect(findProductCandidates("água", [water, larger]).map((p) => p.id)).toEqual([
    "water3",
    "water10",
  ]);
  expect(findMatchingProduct("água bac 5ml", [water, larger])).toBeUndefined();
  expect(findMatchingProduct("água", [{ ...water, archived: true }, other])).toBeUndefined();
  expect(findMatchingProduct("Águas para peptídeos", [other, water])?.id).toBe("peptide");
  expect(findMatchingProduct("água box com 10", [water])).toBeUndefined();
});
