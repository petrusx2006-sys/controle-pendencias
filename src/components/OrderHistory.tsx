import { History, Clock3 } from "lucide-react";
import type { OrderEvent } from "@/lib/order-history";

const date = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const time = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  hour: "2-digit",
  minute: "2-digit",
});
function When({ at }: { at: string }) {
  const value = new Date(at);
  return (
    <time dateTime={at} title="Horário de Brasília">
      {date.format(value)} às {time.format(value)}
    </time>
  );
}
export function OrderHistory({ history }: { history: OrderEvent[] }) {
  const latest = history[0];
  if (!latest)
    return (
      <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">
        Nenhuma alteração registrada.
      </p>
    );
  return (
    <footer className="mt-4 border-t pt-3 text-xs leading-5 text-muted-foreground">
      <div className="flex items-start gap-2">
        <Clock3 size={15} className="mt-0.5 shrink-0" />
        <span className="break-words">
          {latest.action === "Ficha criada"
            ? "Ficha criada"
            : latest.action === "Pedido enviado pelo link"
              ? "Pedido enviado"
              : "Ficha alterada"}{" "}
          por <strong className="text-foreground">{latest.author}</strong> em{" "}
          <When at={latest.at} />
        </span>
      </div>
      <details className="mt-1">
        <summary className="w-fit cursor-pointer py-1 font-semibold text-primary">
          <History className="mx-1 inline" size={15} />
          Histórico de alterações ({history.length})
        </summary>
        <p className="my-1">Horário de Brasília</p>
        <ol className="max-h-64 divide-y overflow-y-auto rounded-lg border bg-card px-3">
          {history.map((item) => (
            <li key={item.id} className="py-2">
              <div className="flex flex-wrap justify-between gap-x-3">
                <strong className="break-all text-foreground">{item.author}</strong>
                <When at={item.at} />
              </div>
              <p className="first-letter:uppercase">{item.action}</p>
            </li>
          ))}
        </ol>
      </details>
    </footer>
  );
}
