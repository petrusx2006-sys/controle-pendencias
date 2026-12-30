import { onlyDigits } from "./cpf";
import { orderDateOf } from "./order-date";
import { orderStatus } from "./order-overview";
import type { Client, Round } from "./store";
import { normalizeImportedPhone, type WhatsappDraft } from "./whatsapp-import";

type Identity = "CPF" | "nome e celular" | "nome e e-mail" | "nome";
type Candidate = Pick<WhatsappDraft, "name"> &
  Partial<Pick<WhatsappDraft, "cpf" | "email" | "phone" | "items">>;

function normalize(text = "") {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function identity(candidate: Candidate, client: Client): Identity | null {
  const cpf = onlyDigits(candidate.cpf ?? "");
  const stored = onlyDigits(client.cpf ?? "");
  if (cpf.length === 11 && stored.length === 11) {
    if (cpf !== stored) return null;
    if (!/^(\d)\1+$/.test(cpf)) return "CPF";
  }
  const name = normalize(candidate.name);
  if (!name || (name !== normalize(client.name) && name !== normalize(client.nome_completo)))
    return null;
  const phone = onlyDigits(normalizeImportedPhone(candidate.phone ?? ""));
  const otherPhone = onlyDigits(normalizeImportedPhone(client.telefone ?? ""));
  const bothPhones = /^\d{10,11}$/.test(phone) && /^\d{10,11}$/.test(otherPhone);
  if (bothPhones && phone === otherPhone) return "nome e celular";
  const email = candidate.email?.trim().toLowerCase();
  const otherEmail = client.email?.trim().toLowerCase();
  if (email && email === otherEmail) return "nome e e-mail";
  if (bothPhones || (email && otherEmail)) return null;
  return "nome";
}

// Somar linhas repetidas permite reconhecer o mesmo pedido mesmo se a ordem das linhas mudar.
function signature(lines: { key: string | undefined; qty: number | null }[]) {
  if (!lines.length) return null;
  const totals = new Map<string, number>();
  for (const { key, qty } of lines) {
    if (!key || !qty || !Number.isSafeInteger(qty) || qty < 1) return null;
    totals.set(key, (totals.get(key) ?? 0) + qty);
  }
  return JSON.stringify([...totals].sort(([a], [b]) => a.localeCompare(b)));
}

const productKey = (name?: string) => normalize(name).replace(/(\d)\s+(mg|ui|ml)\b/g, "$1$2");
const statuses = { pendentes: "Pendente", entregues: "Entregue", cancelados: "Cancelado" };

export function findPreviousOrders(candidate: Candidate, rounds: Round[]) {
  const items = candidate.items ?? [];
  const ids = signature(items.map((item) => ({ key: item.productId, qty: item.quantity })));
  const primary = rounds[0]?.products;
  const names =
    ids && rounds.length > 1
      ? signature(
          items.map((item) => ({
            key: productKey(primary?.find((p) => p.id === item.productId)?.name),
            qty: item.quantity,
          })),
        )
      : null;
  const matches = [];
  for (const [index, round] of rounds.entries()) {
    for (const client of round.clients) {
      const reason = identity(candidate, client);
      if (!reason) continue;
      const lines = client.items.map((item) => ({
        id: item.productId,
        qty: item.qty,
        name: item.sale?.name ?? round.products.find((p) => p.id === item.productId)?.name,
      }));
      // IDs têm escopo de catálogo. Nos catálogos antigos, conferir nome e dosagem.
      const sameItems =
        index === 0
          ? !!ids && ids === signature(lines.map((line) => ({ key: line.id, qty: line.qty })))
          : !!names &&
            names ===
              signature(lines.map((line) => ({ key: productKey(line.name), qty: line.qty })));
      matches.push({
        id: JSON.stringify([round.id, client.id]),
        name: client.name,
        reason,
        sameItems,
        date: orderDateOf(client),
        status: statuses[orderStatus(client)],
        summary: lines
          .map((line) => line.qty + " × " + (line.name || "Produto indisponível"))
          .join(" · "),
      });
    }
  }
  return matches.sort(
    (a, b) =>
      Number(b.sameItems) - Number(a.sameItems) ||
      Number(a.reason === "nome") - Number(b.reason === "nome") ||
      (b.date ?? "").localeCompare(a.date ?? ""),
  );
}

export type PreviousOrder = ReturnType<typeof findPreviousOrders>[number];
