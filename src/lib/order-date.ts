const timeZone = "America/Sao_Paulo";

/** A data comercial usada para agrupar pedidos no calendário brasileiro. */
export function orderCalendarDate(value: string): string | null {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function groupOrdersByDate<T extends { createdAt?: string }>(orders: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const order of orders) {
    const date = order.createdAt ? orderCalendarDate(order.createdAt) : null;
    const key = date ?? "sem-data";
    const group = groups.get(key) ?? [];
    group.push(order);
    groups.set(key, group);
  }
  return new Map([...groups.entries()].sort(([a], [b]) => {
    if (a === "sem-data") return 1;
    if (b === "sem-data") return -1;
    return b.localeCompare(a);
  }));
}
