import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Minus, Plus, PackageCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { readInventory, updateInventory } from "@/lib/inventory.functions";
import type { InventoryAction } from "@/lib/inventory";
import type { Client, Inventory as InventoryData, Product } from "@/lib/store";

function useInventory() {
  const read = useServerFn(readInventory),
    update = useServerFn(updateInventory);
  const [inventory, setInventory] = useState<InventoryData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [uncertain, setUncertain] = useState(false);
  const pending = useRef<InventoryAction | null>(null);
  const refresh = useCallback(async () => {
    try {
      setInventory(await read());
    } catch {
      setError("Não foi possível carregar o estoque.");
    }
  }, [read]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const apply = async (action: InventoryAction) => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setError("");
    const retry = pending.current ?? action;
    pending.current = retry;
    try {
      const result = await update({ data: retry });
      if (!result.ok) {
        pending.current = null;
        setUncertain(false);
        setError(result.error);
        return false;
      }
      pending.current = null;
      setUncertain(false);
      await refresh();
      window.dispatchEvent(new Event("focus"));
      return true;
    } catch (e) {
      // Se a resposta se perder, repetir com o mesmo identificador evita baixa duplicada.
      const message = e instanceof Error ? e.message : "";
      if (
        /Estoque insuficiente|ultrapassa|Item repetido|Produto indisponível|Produto não encontrado|Ficha indisponível|pedido cancelado|item mudou|Quantidade de estoque inválida|Operação inválida/i.test(
          message,
        )
      ) {
        pending.current = null;
        setUncertain(false);
        setError(message);
      } else {
        setUncertain(true);
        setError(
          "Não foi possível confirmar a operação. Use Tentar novamente para verificar o resultado.",
        );
      }
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  return {
    inventory,
    error,
    busy,
    uncertain,
    retry: () => pending.current && apply(pending.current),
    apply,
  };
}

function Amount({ onChange, disabled }: { onChange: (value: number) => void; disabled: boolean }) {
  const [amount, setAmount] = useState("");
  const apply = (sign: number) => {
    const qty = amount === "" ? 1 : Number(amount);
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > 100000) return;
    onChange(sign * qty);
    setAmount("");
  };
  return (
    <div className="flex w-full min-w-0 items-center gap-1">
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="h-9 w-9 shrink-0"
        aria-label="Retirar do estoque"
        disabled={disabled}
        onClick={() => apply(-1)}
      >
        <Minus size={16} />
      </Button>
      <Input
        aria-label="Quantidade para movimentar"
        type="number"
        min={1}
        max={100000}
        placeholder="1"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        className="h-9 min-w-0 flex-1 px-1 text-center"
      />
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="h-9 w-9 shrink-0"
        aria-label="Adicionar ao estoque"
        disabled={disabled}
        onClick={() => apply(1)}
      >
        <Plus size={16} />
      </Button>
    </div>
  );
}

export function InventoryPanel({ products }: { products: Product[] }) {
  const { inventory, error, busy, uncertain, retry, apply } = useInventory();
  const [query, setQuery] = useState("");
  const unique = [...new Map(products.filter((p) => !p.archived).map((p) => [p.id, p])).values()];
  const filtered = unique.filter((p) =>
    p.name.toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR")),
  );
  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold">Controle de estoque</h2>
        <p className="text-sm text-muted-foreground">
          O saldo é contado em unidades. Para um box, adicione 10 unidades.
        </p>
      </div>
      <Input
        aria-label="Buscar no estoque"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Buscar produto"
        className="max-w-sm"
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {uncertain && (
        <Button type="button" variant="outline" disabled={busy} onClick={() => void retry()}>
          Tentar novamente
        </Button>
      )}
      {!inventory ? (
        <p>Carregando estoque…</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
            {filtered.map((p) => (
              <article
                key={p.id}
                className="flex min-w-0 flex-col rounded-xl border bg-card p-2.5 shadow-sm"
              >
                <h3 className="min-h-10 break-words text-sm font-semibold leading-5">{p.name}</h3>
                <p className="mb-2 mt-auto pt-1 text-xs text-muted-foreground">
                  Disponível{" "}
                  <strong className="text-base text-foreground">
                    {inventory.balances[p.id] ?? 0}
                  </strong>{" "}
                  unidades
                </p>
                <Amount
                  disabled={busy || uncertain}
                  onChange={(delta) => {
                    void apply({
                      kind: "adjustment",
                      productId: p.id,
                      delta,
                      requestId: crypto.randomUUID(),
                    });
                  }}
                />
              </article>
            ))}
          </div>
          {filtered.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhum produto encontrado. Cadastre produtos na tabela para controlar o estoque.
            </p>
          )}
          <details className="rounded-xl border bg-card p-4">
            <summary className="cursor-pointer font-semibold">
              Histórico de movimentações ({inventory.movements.length})
            </summary>
            <ul className="mt-3 max-h-96 divide-y overflow-auto text-sm">
              {inventory.movements.map((m) => (
                <li key={m.id} className="py-2">
                  <strong>
                    {m.delta > 0 ? "+" : ""}
                    {m.delta} · {m.productName}
                  </strong>
                  <p className="text-muted-foreground">
                    {m.kind === "release"
                      ? "Liberação"
                      : m.kind === "return"
                        ? "Devolução"
                        : "Ajuste manual"}
                    {m.clientName ? " · " + m.clientName : ""} · {m.author} ·{" "}
                    {new Date(m.at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                  </p>
                  {m.reason && <p>Motivo: {m.reason}</p>}
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </section>
  );
}

type ReleaseStockProps = { client: Client; products: Product[]; disabled: boolean };
export function ReleaseStock(props: ReleaseStockProps) {
  const [open, setOpen] = useState(false);
  return (
    <section className="mt-3 rounded-xl border bg-card p-3">
      <button
        type="button"
        aria-expanded={open}
        className="cursor-pointer font-semibold text-primary"
        onClick={() => setOpen(!open)}
      >
        <PackageCheck size={16} className="mr-2 inline" />
        Liberar produtos do estoque
      </button>
      {open && <ReleaseStockContent {...props} />}
    </section>
  );
}
function ReleaseStockContent({
  client,
  products,
  disabled,
}: {
  client: Client;
  products: Product[];
  disabled: boolean;
}) {
  const { inventory, error, busy, uncertain, retry, apply } = useInventory();
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [returning, setReturning] = useState(false);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState("");
  const released = inventory?.releases[client.id] ?? {};
  const submit = async () => {
    if (
      Object.values(quantities).some(
        (value) => value !== "" && (!Number.isSafeInteger(Number(value)) || Number(value) < 0),
      )
    ) {
      setNotice("Use apenas quantidades inteiras iguais ou maiores que zero.");
      return;
    }
    const lines = client.items
      .map((item) => ({ itemId: item.id, qty: Number(quantities[item.id] ?? 0) }))
      .filter((l) => l.qty > 0);
    if (!lines.length) {
      setNotice("Informe a quantidade de pelo menos um produto.");
      return;
    }
    if (lines.some((l) => !Number.isSafeInteger(l.qty))) {
      setNotice("Use apenas quantidades inteiras.");
      return;
    }
    if (returning && lines.length !== 1) {
      setNotice("Para registrar o motivo, devolva um item por vez.");
      return;
    }
    if (returning && reason.trim().length < 3) {
      setNotice("Informe o motivo da devolução.");
      return;
    }
    setNotice("");
    const requestId = crypto.randomUUID();
    const action: InventoryAction = returning
      ? {
          kind: "return",
          requestId,
          clientId: client.id,
          itemId: lines[0]!.itemId,
          qty: lines[0]!.qty,
          reason: reason.trim(),
        }
      : { kind: "release", requestId, clientId: client.id, lines };
    if (await apply(action)) {
      setQuantities({});
      setReason("");
      setNotice(returning ? "Devolução registrada." : "Produtos liberados do estoque.");
    }
  };
  return (
    <>
      <p className="mt-2 text-xs text-muted-foreground">
        A liberação retira unidades do estoque e marca o item como entregue quando toda a quantidade
        for liberada.
      </p>
      {uncertain && (
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() =>
            void (async () => {
              if (await retry()) {
                setQuantities({});
                setReason("");
                setNotice("Operação confirmada.");
              }
            })()
          }
        >
          Tentar novamente
        </Button>
      )}
      {!inventory ? (
        <p className="mt-2 text-sm">Carregando…</p>
      ) : (
        <div className="mt-2 space-y-2">
          {client.items.map((item) => {
            const p = products.find((p) => p.id === item.productId);
            const done = released[item.id] ?? 0;
            return (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/50 p-2 text-sm"
              >
                <input
                  type="checkbox"
                  aria-label={"Selecionar " + (p?.name ?? item.id)}
                  checked={Number(quantities[item.id] ?? 0) > 0}
                  disabled={busy || uncertain || (returning ? done <= 0 : item.qty - done <= 0)}
                  onChange={(e) =>
                    setQuantities({ ...quantities, [item.id]: e.target.checked ? "1" : "" })
                  }
                />
                <span className="min-w-0 flex-1">
                  <strong>{item.sale?.name ?? p?.name ?? "Produto removido"}</strong>
                  <br />
                  <small>
                    Pedido {item.qty} · Liberado {done} · Estoque{" "}
                    {inventory.balances[item.productId] ?? 0}
                  </small>
                </span>
                <label className="text-xs">
                  {returning ? "Devolver" : "Liberar"}
                  <Input
                    className="w-20"
                    aria-label={(returning ? "Devolver " : "Liberar ") + (p?.name ?? item.id)}
                    type="number"
                    min={0}
                    max={returning ? done : item.qty - done}
                    value={quantities[item.id] ?? ""}
                    onChange={(e) => setQuantities({ ...quantities, [item.id]: e.target.value })}
                  />
                </label>
              </div>
            );
          })}
        </div>
      )}
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={returning}
          onChange={(e) => {
            setReturning(e.target.checked);
            setQuantities({});
            setNotice("");
          }}
        />
        Corrigir liberação e devolver ao estoque
      </label>
      {returning && (
        <label className="mt-2 block text-sm">
          Motivo da devolução
          <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
        </label>
      )}
      {(error || notice) && (
        <p role={error ? "alert" : "status"} className="mt-2 text-sm">
          {error || notice}
        </p>
      )}
      {disabled && (
        <p className="mt-2 text-xs">Aguarde a ficha ser salva antes de movimentar o estoque.</p>
      )}
      <Button
        className="mt-3"
        type="button"
        onClick={() => void submit()}
        disabled={!inventory || busy || uncertain || disabled || (!returning && !!client.cancelled)}
      >
        {busy ? "Salvando…" : returning ? "Confirmar devolução" : "Confirmar liberação"}
      </Button>
    </>
  );
}
