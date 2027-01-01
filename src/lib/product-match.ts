import type { Product } from "./store";

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\b(\d+)\s+(mg|ui|ml)\b/g, "$1$2");
const doses = (s: string) =>
  [...s.matchAll(/\b(\d+)\s*(mg|ui|ml)\b/g)].map((m) => `${m[1]}${m[2]}`);
const aliases: [RegExp, RegExp][] = [
  [/^rita(?: retatrutida)?$/, /^rita\b/],
  [/^tereza(?: tirzepatida)?$/, /^tereza\b/],
  [/^(?:reta|retatrutide|retatrutida)$/, /^retatrutida\b/],
  [/^(?:tirze|tirzepatide|tirzepatida)$/, /^tirzepatida\b/],
  [/^(?:cagri|cagrilintide)$/, /^cagrilintide\b/],
  [/^(?:tesa|tesamorelin|tesamorelina)$/, /^tesamorelin\b/],
  [/^hgh$/, /^hgh\b/],
  [/^cbl\s*514$/, /^cbl514\b/],
  [/^ghk\s*cu$/, /^ghk cu\b/],
  [/^ahk\s*cu$/, /^ahk cu\b/],
  [/^(?:sluup|slupp)(?:\s*332)?$/, /^slupp 332\b/],
  [/^cjc(?:\s*1295)?\s*ipamorelin$/, /^cjc 1295 ipamorelin\b/],
  [/^(?:wolverine|tb(?:\s*500)?\s*bpc(?:\s*157)?|bpc(?:\s*157)?\s*tb(?:\s*500)?)$/, /^wolverine\b/],
  [/^(?:mots\s*c|motsc)$/, /^mots c\b/],
  [/^caneta\s+synedica$/, /^caneta synedica\b/],
  [/^kisspeptin(?:\s*10)?$/, /^kisspeptin 10\b/],
  [/^5\s*(?:amino|amini)\s*1mq$/, /^5 amini 1mq\b/],
  [/^lemon\s*bot(?:t)?le$/, /^lemon bottle\b/],
  [/^(?:bpc|bcp)\s*157$/, /^bpc 157\b/],
  [/^tb\s*500$/, /^tb 500\b/],
  [/^klow(?: e)?$/, /^klow\b/],
];

/** Sugestões para conferência; a ausência de dosagem não implica escolha automática. */
export function findProductCandidates(name: string, products: Product[]): Product[] {
  const available = products.filter((p) => !p.archived);
  const source = norm(name).replace(/^box mix \d+ /, "");
  const sourceDoses = doses(source);
  const key = source
    .replace(/\b\d+\s*(?:mg|ui|ml)\b/g, " ")
    .replace(/\b(?:box|caixa) com 10\b/g, " ")
    .replace(/\b(?:ampola|ampolas|vial|viais|frasco|frascos)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  // Água e água bac se referem à água bacteriostática. Volumes diferentes exigem escolha.
  if (key === "agua" || key === "agua bac") {
    return available.filter((p) => {
      const target = norm(p.name);
      const targetDoses = doses(target);
      return (
        /^agua bacteriostatica\b/.test(target) &&
        (!sourceDoses.length ||
          (sourceDoses.length === targetDoses.length &&
            sourceDoses.every((d, i) => d === targetDoses[i])))
      );
    });
  }
  // BB é uma sigla específica para esta combinação e dosagem, inclusive sem dose no texto.
  if (key === "bb") {
    if (sourceDoses.length && (sourceDoses.length !== 1 || sourceDoses[0] !== "20mg")) return [];
    return available.filter((p) => norm(p.name) === "bpc157 tb500 20mg");
  }
  const alias = aliases.find(([pattern]) => pattern.test(key));
  return available.filter((p) => {
    const target = norm(p.name);
    const targetDoses = doses(target);
    if (
      sourceDoses.length &&
      (sourceDoses.length !== targetDoses.length ||
        sourceDoses.some((d, i) => d !== targetDoses[i]))
    )
      return false;
    if (alias) return alias[1].test(target);
    const targetKey = target
      .replace(/\b\d+\s*(?:mg|ui|ml)\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return key === targetKey;
  });
}

/** Sugestões com dados incompletos ou divergentes exigem escolha e conferência. */
export function findProductReviewCandidates(name: string, products: Product[]): Product[] {
  const strict = findProductCandidates(name, products);
  if (strict.length) return strict;
  const source = norm(name)
    .replace(/\b\d+\s*(?:mg|ui|ml)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const nad = source.match(/^nad\s*(100|500|1000)$/);
  const pattern = /^ss\s*31$/.test(source)
    ? /^ss 31$/
    : /^(?:semax selank|selank semax)$/.test(source)
      ? /^selank semax\b/
      : nad
        ? new RegExp(`^nad ${nad[1]}mg$`)
        : undefined;
  return pattern ? products.filter((p) => !p.archived && pattern.test(norm(p.name))) : [];
}

/** Só seleciona automaticamente quando a identificação e a dosagem são inequívocas. */
export type ProductAliases = Record<string, { productId: string; productName: string }>;

/** Guarda apenas a expressão completa, quando a dosagem confere com a escolha. */
export function productAliasKey(name: string, product: Product): string | undefined {
  const source = norm(name);
  const given = doses(source);
  const target = doses(norm(product.name));
  if (!given.length || /\b(?:box|caixa) com 10\b/.test(source)) return undefined;
  if (given.length !== target.length || given.some((d, i) => d !== target[i])) return undefined;
  return source;
}

/** Registra apenas escolhas feitas pelo organizador para nomes com dosagem compatível. */
export function rememberProductAliases(
  existing: ProductAliases,
  items: { name: string; productId?: string | undefined; learnAlias?: boolean | undefined }[],
  products: Product[],
): ProductAliases {
  const result = { ...existing };
  for (const item of items) {
    const product =
      item.learnAlias && item.productId
        ? products.find((p) => p.id === item.productId && !p.archived)
        : undefined;
    const key = product ? productAliasKey(item.name, product) : undefined;
    if (key && product) result[key] = { productId: product.id, productName: norm(product.name) };
  }
  return result;
}

export function findMatchingProduct(
  name: string,
  products: Product[],
  learned: ProductAliases = {},
): Product | undefined {
  const available = products.filter((p) => !p.archived);
  const source = norm(name);
  // Uma caixa inteira pode exigir conversão de quantidades: pedir conferência.
  if (/\b(?:box|caixa) com 10\b/.test(source)) return undefined;
  // Prioriza a definição da equipe mesmo se houver outro produto chamado apenas "água".
  if (/^agua(?: bac)?(?: \d+(?:mg|ui|ml))?$/.test(source)) {
    const candidates = findProductCandidates(name, available);
    return candidates.length === 1 ? candidates[0] : undefined;
  }
  const exact = available.filter((p) => norm(p.name) === source);
  if (exact.length === 1) return exact[0];
  if (!doses(source).length) {
    if (source !== "bb") return undefined;
    const candidates = findProductCandidates(name, available);
    return candidates.length === 1 ? candidates[0] : undefined;
  }
  const alias = learned[source];
  const remembered =
    alias && available.find((p) => p.id === alias.productId && norm(p.name) === alias.productName);
  if (remembered && productAliasKey(name, remembered) === source) return remembered;
  const candidates = findProductCandidates(name, available);
  return candidates.length === 1 ? candidates[0] : undefined;
}
