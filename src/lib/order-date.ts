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

/** Datas sem hora são guardadas como dia de calendário, sem alterar a data de criação. */
export function orderDateTimestamp(value: string): string | null {
  const date = dateAtUtcMidnight(value);
  if (!date) return null;
  date.setUTCHours(12);
  return date.toISOString();
}

export function orderDateOf(order: { orderDate?: string; createdAt?: string }): string | null {
  if (order.orderDate && dateAtUtcMidnight(order.orderDate)) return order.orderDate;
  return order.createdAt ? orderCalendarDate(order.createdAt) : null;
}

export function groupOrdersByDate<T extends { orderDate?: string; createdAt?: string }>(orders: T[], order: "asc" | "desc" = "desc"): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const order of orders) {
    const date = orderDateOf(order);
    const key = date ?? "sem-data";
    const group = groups.get(key) ?? [];
    group.push(order);
    groups.set(key, group);
  }
  return new Map([...groups.entries()].sort(([a], [b]) => {
    if (a === "sem-data") return 1;
    if (b === "sem-data") return -1;
    return order === "asc" ? a.localeCompare(b) : b.localeCompare(a);
  }));
}

// Feriados nacionais fixados em lei, no formato mês-dia.
const nationalHolidays = new Set(["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"]);

// Sexta-feira da Paixão é móvel e depende da data da Páscoa.
function goodFriday(year: number): string {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  const date = new Date(Date.UTC(year, month - 1, day - 2));
  return date.toISOString().slice(0, 10);
}

function dateAtUtcMidnight(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

function businessDay(date: Date): boolean {
  const weekday = date.getUTCDay();
  const key = date.toISOString().slice(0, 10);
  return weekday !== 0 && weekday !== 6 && !nationalHolidays.has(key.slice(5)) && key !== goodFriday(date.getUTCFullYear());
}

/** Conta a partir do dia seguinte ao pedido, sem fins de semana ou feriados nacionais. */
export function orderDeadline(createdAt: string, businessDays: number, now = new Date()) {
  const start = orderCalendarDate(createdAt);
  const today = orderCalendarDate(now.toISOString());
  if (!start || !today || !Number.isInteger(businessDays) || businessDays < 1 || businessDays > 1000) return null;
  const cursor = dateAtUtcMidnight(start);
  if (!cursor) return null;
  let elapsed = 0;
  let dueDate = "";
  let count = 0;
  while (!dueDate || cursor.toISOString().slice(0, 10) < today) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const key = cursor.toISOString().slice(0, 10);
    if (!businessDay(cursor)) continue;
    count++;
    if (key <= today) elapsed++;
    if (count === businessDays) dueDate = key;
  }
  return { dueDate, elapsed, remaining: Math.max(0, businessDays - elapsed), overdue: today > dueDate };
}
