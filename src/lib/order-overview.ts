import { orderDateOf, orderDateTimestamp, orderDeadline } from "./order-date";
import { clientTotals, type Client, type Data } from "./store";

export function orderStatus(c: Client) {
  if (c.cancelled) return "cancelados";
  return c.items.length > 0 && c.items.every((i) => i.delivered) ? "entregues" : "pendentes";
}

export function timing(c: Client, now: Date) {
  const status = orderStatus(c);
  const date = orderDateOf(c);
  const stamp = date && orderDateTimestamp(date);
  const deadline =
    stamp && c.deliveryBusinessDays
      ? orderDeadline(stamp, c.deliveryBusinessDays, c.deliveredAt ? new Date(c.deliveredAt) : now)
      : null;
  if (status === "cancelados")
    return { status, date, deadline, tone: "neutral", text: "Cancelado" };
  if (status === "entregues") return { status, date, deadline, tone: "done", text: "Entregue" };
  if (!deadline)
    return { status, date, deadline, tone: "neutral", text: date ? "Sem prazo" : "Sem data" };
  const late = deadline.elapsed - c.deliveryBusinessDays!;
  if (deadline.overdue)
    return {
      status,
      date,
      deadline,
      tone: "late",
      text: late > 0 ? late + (late === 1 ? " dia" : " dias") + " de atraso" : "Em atraso",
    };
  const n = deadline.remaining;
  return {
    status,
    date,
    deadline,
    tone: n <= 3 ? "soon" : "neutral",
    text: n === 0 ? "Vence hoje" : n === 1 ? "Falta 1 dia" : "Faltam " + n + " dias",
  };
}

export function overview(data: Data, now: Date) {
  const entries = data.rounds.flatMap((round) =>
    round.clients.map((client) => ({
      client,
      round,
      selectionKey: JSON.stringify([round.id, client.id]),
      ...timing(client, now),
      ...clientTotals(client, round.products),
    })),
  );
  const pending = entries.filter((e) => e.status === "pendentes");
  const late = pending.filter((e) => e.tone === "late");
  return {
    entries,
    pending: pending.length,
    late: late.length,
    soon: pending.filter((e) => e.tone === "soon").length,
    oldest: late.reduce(
      (max, e) => Math.max(max, e.deadline!.elapsed - e.client.deliveryBusinessDays!),
      0,
    ),
    pendingValue: pending.reduce((sum, e) => sum + e.total, 0),
    missing: pending.some((e) => e.pendentes > 0),
    total: entries.reduce((sum, e) => sum + e.total, 0),
    unread: pending.filter((e) => e.client.online?.unread).length,
    months: [...new Set(entries.map((e) => e.date?.slice(0, 7) ?? "sem-data"))].sort((a, b) =>
      a === "sem-data" ? 1 : b === "sem-data" ? -1 : b.localeCompare(a),
    ),
  };
}
export type Overview = ReturnType<typeof overview>;
export type OrderEntry = Overview["entries"][number];
