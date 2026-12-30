import { publicArt } from "./product-art";
import { z } from "zod";
import { formatCep, formatCpf, formatPhone, isValidCpf, onlyDigits } from "./cpf";
import { brl, type Product, type Sale } from "./store";

export const localPhone = (text: string) => onlyDigits(text).replace(/^55(?=\d{10,11}$)/, "");
export const validPhone = (text: string) => /^[1-9]\d[2-9]\d{7,8}$/.test(localPhone(text));
const money = (price?: number | null) =>
  price != null && Number.isFinite(price) && price > 0 ? Math.round(price * 100) || null : null;

// Projeção pública: nunca enviar o estado administrativo ou as fichas ao catálogo.
export function catalog(products: Product[]) {
  return products
    .filter((p) => !p.archived && p.name.trim())
    .map((p) => ({
      ...publicArt(p.art),
      id: p.id,
      name: p.name.trim(),
      box: money(p.boxPrice),
      unit: money(p.price),
      single: p.boxPrice == null && !!money(p.price),
    }))
    .filter((p) => p.box || p.single);
}
export type Offer = ReturnType<typeof catalog>[number];

const field = z
  .string()
  .trim()
  .min(1, "Preencha os campos obrigatórios.")
  .max(200, "Use até 200 caracteres.");
export const deliverySchema = z.object({
  nome_completo: field.min(2, "Informe o nome completo."),
  cpf: field.refine(isValidCpf, "Confira os dígitos do CPF.").transform(formatCpf),
  telefone: field
    .refine(validPhone, "Confira o celular com DDD.")
    .transform((v) => formatPhone(localPhone(v))),
  email: field.email("Confira seu e-mail."),
  cep: field.refine((v) => onlyDigits(v).length === 8, "Confira o CEP.").transform(formatCep),
  rua: field,
  numero: field,
  complemento: z.string().trim().max(200),
  bairro: field,
  cidade: field,
  estado: field
    .toUpperCase()
    .refine(
      (v) =>
        "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO"
          .split(" ")
          .includes(v),
      "Informe a sigla do estado.",
    ),
});
export type Delivery = z.input<typeof deliverySchema>;
const row = z.object({ id: field, qty: z.number().int().positive().safe() });
const group = z.object({
  kind: z.enum(["box", "mix", "single"]),
  rows: z.array(row).min(1).max(10),
});
export type Group = z.infer<typeof group>;
export type Row = z.infer<typeof row>;
export const checkoutSchema = z.object({
  requestId: z.string().uuid(),
  delivery: deliverySchema,
  groups: z.array(group).min(1),
  expected: z.string().min(1),
});
export type Checkout = z.infer<typeof checkoutSchema>;
export const count = (rows: Row[]) => rows.reduce((sum, r) => sum + r.qty, 0);
export const kindLabel = { box: "Box fechado", mix: "Box Mix", single: "Avulso" };
export const formatMoney = (cents: number) => brl(cents / 100);

export function quote(groups: Group[], products: Offer[]) {
  if (!groups.length) throw new Error("Adicione produtos ao pedido.");
  const byId = new Map(products.map((p) => [p.id, p]));
  const numbers = { box: 0, mix: 0, single: 0 };
  const lines = groups.flatMap(({ kind, rows }) => {
    const groupNumber = ++numbers[kind];
    if (
      !rows.length ||
      rows.some((r) => !Number.isSafeInteger(r.qty) || r.qty < 1) ||
      new Set(rows.map((r) => r.id)).size !== rows.length ||
      (kind === "mix" ? rows.length < 2 : rows.length !== 1) ||
      (kind !== "single" && count(rows) !== 10)
    )
      throw new Error("Confira a composição dos boxes.");
    return rows.map(({ id, qty }) => {
      const p = byId.get(id);
      if (!p || p.single !== (kind === "single"))
        throw new Error("Produto indisponível nesta modalidade.");
      const cents = kind === "box" ? p.box : p.unit;
      if (!cents) throw new Error("Preço indisponível.");
      const sale: Sale = { kind, group: groupNumber, name: p.name, cents };
      return { productId: id, qty, sale, subtotal: cents * (kind === "box" ? 1 : qty) };
    });
  });
  const total = lines.reduce((sum, l) => sum + l.subtotal, 0);
  if (!Number.isSafeInteger(total)) throw new Error("Confira o total do pedido.");
  return {
    lines,
    total,
    expected: JSON.stringify(
      lines.map((l) => [l.productId, l.sale.name, l.qty, l.sale.kind, l.sale.group, l.sale.cents]),
    ),
  };
}

export function whatsappOrder(
  phone: string,
  code: string,
  name: string,
  order: ReturnType<typeof quote>,
) {
  const summary = [
    "Pedido " + code + " • " + name,
    ...order.lines.map(
      ({ qty, sale }) => kindLabel[sale.kind] + " " + sale.group + " · " + qty + " × " + sale.name,
    ),
    "Total " + formatMoney(order.total),
    "Dados para entrega já enviados pelo site.",
  ];
  const link = "https://wa.me/55" + localPhone(phone) + "?text=";
  const full = link + encodeURIComponent(summary.join("\n"));
  // Em pedidos grandes, envie uma referência curta para não truncar a URL no celular.
  return full.length <= 2000
    ? full
    : link +
        encodeURIComponent(
          [
            summary[0],
            "Total " + formatMoney(order.total),
            "Itens e dados para entrega já enviados pelo site.",
          ].join("\n"),
        );
}
