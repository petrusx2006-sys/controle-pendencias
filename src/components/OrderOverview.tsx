import {
  CalendarClock,
  ClockAlert,
  Package,
  Clock3,
  CheckCheck,
  CircleCheck,
  CircleDashed,
  ChevronDown,
} from "lucide-react";
import { brl } from "@/lib/store";
import type { Overview, OrderEntry } from "@/lib/order-overview";

export function OrderOverview({
  stats,
  filter,
}: {
  stats: Overview;
  filter: (value: string) => void;
}) {
  const { oldest } = stats;
  return (
    <div className="cp-summary">
      <button onClick={() => filter("")} className="cp-metric cp-hero">
        <img aria-hidden src="/order-boxes.svg" alt="" />
        <span>
          <Package size={19} />
          Pendentes
        </span>
        <strong>{stats.pending}</strong>
        <small>
          {brl(stats.pendingValue)} {stats.missing ? "em itens com preço" : "em pedidos"}
        </small>
      </button>
      <button onClick={() => filter("overdue")} className="cp-metric">
        <i className="late">
          <ClockAlert size={22} />
        </i>
        <span>Em atraso</span>
        <strong>{stats.late}</strong>
        <small>
          {oldest
            ? "Maior atraso de " + oldest + (oldest === 1 ? " dia útil" : " dias úteis")
            : stats.late
              ? "Prazo ultrapassado"
              : "Nenhum prazo vencido"}
        </small>
      </button>
      <button onClick={() => filter("soon")} className="cp-metric">
        <i className="soon">
          <CalendarClock size={22} />
        </i>
        <span>Perto do prazo</span>
        <strong>{stats.soon}</strong>
        <small>Vencem em até 3 dias úteis</small>
      </button>
    </div>
  );
}

const parts = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
export function OrderRow({
  entry,
  open,
  toggle,
  selected,
  onSelect,
}: {
  entry: OrderEntry;
  open: boolean;
  toggle: () => void;
  selected: boolean;
  onSelect: (checked: boolean) => void;
}) {
  const { client: c, date, tone, text, total, pendentes } = entry;
  const words = c.name.trim().split(/\s+/);
  const initials =
    (words[0]?.charAt(0) ?? "") + (words.length > 1 ? (words.at(-1)?.charAt(0) ?? "") : "");
  const paid = c.paymentStatus === "confirmed";
  const Icon = tone === "done" ? CheckCheck : tone === "late" ? ClockAlert : Clock3;
  const dateLabel = date
    ? parts
        .format(new Date(date + "T12:00:00Z"))
        .replaceAll(" de ", " ")
        .replace(".", "")
    : "Sem data";
  return (
    <div className="cp-row">
      <input
        type="checkbox"
        aria-label={`Selecionar ${c.name} para PDF`}
        checked={selected}
        onChange={(e) => onSelect(e.target.checked)}
      />
      <button className="cp-person" onClick={toggle} aria-expanded={open}>
        <span aria-hidden className={"cp-avatar a" + ((c.name.charCodeAt(0) || 0) % 5)}>
          {initials.toUpperCase()}
        </span>
        <span>
          {c.name || "(sem nome)"}
          {c.online && (
            <small>
              {c.online.unread ? "Novo" : "Site"} · {c.online.code}
            </small>
          )}
        </span>
      </button>
      <span className="cp-date">
        <span>Pedido </span>
        {dateLabel}
        {entry.deadline && (
          <small>Prazo {entry.deadline.dueDate.split("-").reverse().join("/")}</small>
        )}
      </span>
      <span
        className={"cp-pill " + tone}
        title={
          entry.deadline
            ? "Vencimento em " + entry.deadline.dueDate.split("-").reverse().join("/")
            : undefined
        }
      >
        <Icon size={14} />
        {text}
      </span>
      <span className="cp-payment">
        {paid ? <CircleCheck size={16} /> : <CircleDashed size={16} />}
        <span className="sr-only">Pagamento </span>
        {paid ? "Confirmado" : "Pendente"}
      </span>
      <span className="cp-value">
        {pendentes && !total ? "A definir" : brl(total)}
        {pendentes > 0 && total > 0 && <small>Parcial</small>}
      </span>
      <button
        className="cp-chevron"
        onClick={toggle}
        aria-expanded={open}
        aria-label={open ? "Fechar ficha" : "Abrir ficha"}
      >
        <ChevronDown size={18} />
      </button>
    </div>
  );
}
