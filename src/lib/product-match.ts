import type { Product } from "./store";

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");

/** Só identifica apelidos conhecidos e exige a mesma dosagem quando informada. */
export function findMatchingProduct(name: string, products: Product[]): Product | undefined {
  const available = products.filter((p) => !p.archived);
  const exact = available.filter((p) => norm(p.name) === norm(name));
  if (exact.length === 1) return exact[0];
  const source = norm(name).replace(/^box mix \d+ /, "");
  // Um box inteiro não é uma unidade: pedir conferência da quantidade.
  if (/\bbox com 10\b/.test(source)) return undefined;
  const dose = source.match(/\b(\d+)\s*(mg|ui|ml)\b/);
  if (!dose) return undefined;
  const aliases: [RegExp, RegExp][] = [
    [/^rita\b/, /^rita\b/], [/^tereza\b/, /^tereza\b/],
    [/^(?:reta|retatrutide|retatrutida)\b/, /^retatrutida\b/],
    [/^(?:tirze|tirzepatida)\b/, /^tirzepatida\b/],
    [/^(?:cagri|cagrilintide)\b/, /^cagrilintide\b/],
    [/^(?:tesa|tesamorelin)\b/, /^tesamorelin\b/],
    [/^hgh\b/, /^hgh\b/], [/^cbl\s*514\b/, /^cbl514\b/],
    [/^ghk\s*cu\b/, /^ghk cu\b/], [/^ahk\s*cu\b/, /^ahk cu\b/],
    [/^(?:sluup|slupp)(?:\s*332)?\b/, /^slupp 332\b/],
    [/^cjc(?:\s*1295)?\s*ipamorelin\b/, /^cjc 1295 ipamorelin\b/],
    [/^wolverine\b/, /^wolverine\b/], [/^kisspeptin(?:\s*10)?\b/, /^kisspeptin 10\b/],
    [/^5\s*amino\s*1mq\b/, /^5 amini 1mq\b/],
    [/^lemon\s*bot(?:t)?le\b/, /^lemon bottle\b/],
  ];
  const pair = aliases.find(([pattern]) => pattern.test(source));
  const candidates = available.filter((p) => {
    const text = norm(p.name);
    const targetDose = text.match(/\b(\d+)\s*(mg|ui|ml)\b/);
    if (!targetDose || targetDose[1] !== dose[1] || targetDose[2] !== dose[2]) return false;
    if (pair) return pair[1].test(text);
    return text.replace(/(\d+)\s+(mg|ui|ml)\b/g, "$1$2") === source.replace(/(\d+)\s+(mg|ui|ml)\b/g, "$1$2");
  });
  return candidates.length === 1 ? candidates[0] : undefined;
}
