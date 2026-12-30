import { ProductPicture } from "./ProductArt";
import { useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Layers,
  MessageCircle,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCep, formatCpf } from "@/lib/cpf";
import {
  count,
  deliverySchema,
  formatMoney,
  kindLabel,
  quote,
  whatsappOrder,
  type Checkout,
  type Delivery,
  type Group,
  type Offer,
  type Row,
} from "@/lib/shop";

type Props = {
  products: Offer[];
  enabled: boolean;
  send: (order: Checkout) => Promise<{ error: string } | { code: string; phone: string }>;
  openWhatsApp: (url: string) => void;
};
const fields: [keyof Delivery, string, string, boolean?][] = [
  ["nome_completo", "Nome completo", "name", true],
  ["cpf", "CPF", "off"],
  ["telefone", "Celular com DDD", "tel"],
  ["email", "E-mail", "email", true],
  ["cep", "CEP", "postal-code"],
  ["estado", "UF", "address-level1"],
  ["rua", "Rua ou avenida", "address-line1", true],
  ["numero", "Número", "off"],
  ["complemento", "Complemento (opcional)", "address-line2"],
  ["bairro", "Bairro", "address-level3"],
  ["cidade", "Cidade", "address-level2"],
];
const tabs = [
  {
    kind: "box",
    name: "Box fechado",
    icon: Package,
    hint: "10 unidades do mesmo produto por box.",
  },
  {
    kind: "mix",
    name: "Box Mix",
    icon: Layers,
    hint: "Misture ao menos 2 produtos, sem taxa adicional.",
  },
  {
    kind: "single",
    name: "Avulsos",
    icon: ShoppingBag,
    hint: "Compre por unidade, sem montar um box.",
  },
] as const;
const searchKey = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const primary = "h-11 bg-teal-800 text-white hover:bg-teal-900";
const panel = "rounded-2xl border border-slate-200 bg-white p-4 sm:p-5";

export function Shop({ products: loadedProducts, enabled, send, openWhatsApp }: Props) {
  // Preserve os preços vistos ao montar o pedido. O servidor confere a tabela antes de salvar.
  const [products] = useState(loadedProducts);
  const [kind, setKind] = useState<Group["kind"]>("box");
  const [search, setSearch] = useState("");
  const [groups, setGroups] = useState<Group[]>([]);
  const [mix, setMix] = useState<Row[]>([]);
  const [checkout, setCheckout] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<{ code: string; url: string } | null>(null);
  const pending = useRef(false);
  const requestId = useRef("");
  const delivery = useRef<Partial<Delivery>>({});
  const offers = new Map(products.map((p) => [p.id, p]));
  const units = count(mix);
  const visible = products.filter(
    (p) =>
      (kind === "single" ? p.single : kind === "mix" ? p.box && p.unit : p.box) &&
      searchKey(p.name).includes(searchKey(search)),
  );
  const getQty = (id: string) => mix.find((r) => r.id === id)?.qty ?? 0;
  function changeMix(id: string, delta: number) {
    const qty = getQty(id) + delta;
    if (qty < 0 || qty > 9 || units + delta > 10) return;
    const next = mix.filter((r) => r.id !== id);
    setMix(qty ? [...next, { id, qty }] : next);
  }
  function changeSingle(id: string, delta: number) {
    const current = groups.find((g) => g.kind === "single" && g.rows[0]?.id === id);
    if (!current && delta > 0) setGroups([...groups, { kind: "single", rows: [{ id, qty: 1 }] }]);
    if (current) {
      const qty = current.rows[0]!.qty + delta;
      setGroups(
        qty
          ? groups.map((g) => (g === current ? { kind: "single", rows: [{ id, qty }] } : g))
          : groups.filter((g) => g !== current),
      );
    }
  }
  const order = groups.length ? quote(groups, products) : null;
  const numbers = { box: 0, mix: 0, single: 0 };
  const groupNumbers = groups.map((g) => ++numbers[g.kind]);
  const mixCost = mix.reduce((sum, r) => sum + r.qty * offers.get(r.id)!.unit!, 0);
  const mixNumber = groups.filter((g) => g.kind === "mix").length + 1;
  const total = (order?.total ?? 0) + mixCost;
  function finishMix() {
    if (units !== 10) return;
    setGroups([...groups, { kind: "mix", rows: mix }]);
    setMix([]);
    setSearch("");
  }
  function goToDelivery(next: boolean) {
    setCheckout(next);
    setError("");
    window.scrollTo(0, 0);
  }
  async function place(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enabled || !order || units || pending.current) return;
    const parsed = deliverySchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Confira os dados.");
      return;
    }
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      requestId.current ||= crypto.randomUUID();
      const result = await send({
        requestId: requestId.current,
        delivery: parsed.data,
        groups,
        expected: order.expected,
      });
      if ("error" in result) {
        setError(result.error);
        return;
      }
      const url = whatsappOrder(result.phone, result.code, parsed.data.nome_completo, order);
      setReceipt({ code: result.code, url });
      window.scrollTo(0, 0);
      openWhatsApp(url);
    } catch {
      setError("Não foi possível confirmar o envio. Tente novamente nesta página.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  if (receipt)
    return (
      <main className="mx-auto mt-10 max-w-lg space-y-5 rounded-2xl border bg-white px-6 py-12 text-center shadow-sm">
        <CheckCircle2 className="mx-auto size-12 text-teal-700" />
        <h1 className="text-2xl font-bold">Pedido {receipt.code} recebido</h1>
        <p>
          Seu pedido já está registrado. Confirme o envio da mensagem no WhatsApp para avisar a
          equipe.
        </p>
        <Button className={primary} asChild>
          <a href={receipt.url}>
            <MessageCircle />
            Abrir WhatsApp novamente
          </a>
        </Button>
        <a className="block text-sm underline" href="/pedido">
          Fazer outro pedido
        </a>
      </main>
    );

  const progress = (
    <div className="cp-progress rounded-xl bg-teal-50 p-3 text-teal-950">
      <div className="flex items-center justify-between text-sm font-semibold">
        <span>Box Mix {mixNumber}</span>
        <span aria-live="polite">{units} de 10 unidades</span>
      </div>
      <div className="my-2 flex gap-1" aria-hidden>
        {Array.from({ length: 10 }, (_, i) => (
          <span
            key={i}
            className={"h-2 flex-1 rounded-sm " + (i < units ? "bg-teal-700" : "bg-teal-100")}
          />
        ))}
      </div>
      <div className="flex justify-between text-sm">
        <span>
          {units === 10
            ? "Mix completo"
            : units === 9
              ? "Falta 1 unidade"
              : "Faltam " + (10 - units) + " unidades"}
        </span>
        <strong>{formatMoney(mixCost)}</strong>
      </div>
      {units === 10 && (
        <Button className={primary + " mt-3 w-full"} onClick={finishMix}>
          <Check />
          Adicionar Mix ao pedido
        </Button>
      )}
    </div>
  );
  const cart = (
    <section id="resumo" className={panel + " scroll-mt-4 space-y-4"}>
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <ShoppingBag size={19} />
        Seu pedido
      </h2>
      {!groups.length && !units && (
        <p className="text-sm text-slate-500">Escolha um box ou um produto avulso para começar.</p>
      )}
      {groups.map((g, i) => (
        <div className="space-y-2 border-t pt-3 text-sm" key={i}>
          <div className="flex items-center justify-between gap-2">
            <strong>
              {kindLabel[g.kind]} {groupNumbers[i]}
            </strong>
            <span className="ml-auto tabular-nums">{formatMoney(quote([g], products).total)}</span>
            {!checkout && (
              <Button
                variant="ghost"
                size="icon"
                aria-label={"Excluir item " + (i + 1)}
                onClick={() => setGroups(groups.filter((_, j) => j !== i))}
              >
                <Trash2 />
              </Button>
            )}
          </div>
          {g.rows.map((row) => (
            <p key={row.id} className="break-words text-slate-600">
              {row.qty} × {offers.get(row.id)?.name}
            </p>
          ))}
          {!checkout && g.kind === "single" && (
            <Stepper
              name={offers.get(g.rows[0]!.id)!.name}
              value={g.rows[0]!.qty}
              change={(delta) => changeSingle(g.rows[0]!.id, delta)}
            />
          )}
        </div>
      ))}
      {units > 0 && (
        <div className="space-y-3 border-t pt-3">
          {progress}
          {mix.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-2 text-sm">
              <span>{offers.get(r.id)?.name}</span>
              <Stepper
                name={offers.get(r.id)!.name}
                value={r.qty}
                max={Math.min(9, r.qty + 10 - units)}
                change={(d) => changeMix(r.id, d)}
              />
            </div>
          ))}
          <div className="flex justify-between gap-2">
            <button className="text-sm underline" onClick={() => setMix([])}>
              Descartar Mix
            </button>
            {units < 10 && (
              <a
                href="#catalogo"
                className="text-sm font-medium text-teal-800 underline"
                onClick={() => {
                  setKind("mix");
                  setSearch("");
                }}
              >
                Completar Mix
              </a>
            )}
          </div>
        </div>
      )}
      <div className="flex justify-between border-t pt-4 text-lg font-semibold">
        <span>{units ? "Total com Mix" : "Total"}</span>
        <span>{formatMoney(total)}</span>
      </div>
      {!checkout && (
        <Button
          className={primary + " w-full"}
          disabled={!enabled || !order || !!units}
          onClick={() => goToDelivery(true)}
        >
          Continuar para entrega
          <ArrowRight />
        </Button>
      )}
      {!!units && (
        <p className="text-xs text-slate-600">
          Adicione o Mix completo ou descarte-o antes de continuar.
        </p>
      )}
    </section>
  );
  return (
    <main className="cp-shop min-h-screen pb-28">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-5">
          <h1 className="flex items-center gap-3 text-xl font-bold tracking-tight sm:text-2xl">
            <img
              src="/pendencias-192.png"
              width={36}
              height={36}
              className="size-7 rounded-lg sm:size-9"
              alt=""
            />
            {checkout ? "Dados de entrega" : "Monte seu pedido"}
          </h1>
          {checkout ? (
            <Button variant="outline" disabled={busy} onClick={() => goToDelivery(false)}>
              <ArrowLeft />
              Voltar
            </Button>
          ) : (
            <a className="flex items-center gap-2 text-sm font-medium text-teal-800" href="#resumo">
              <ShoppingBag size={18} />
              {formatMoney(total)}
            </a>
          )}
        </div>
      </header>
      <div className="mx-auto max-w-7xl px-3 pt-3 sm:px-5 sm:pt-5">
        {!enabled && (
          <p role="status" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
            Catálogo disponível para consulta. A finalização dos pedidos está pausada.
          </p>
        )}
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_350px]">
          {!checkout ? (
            <section id="catalogo" data-mode={kind} className="min-w-0 space-y-3">
              <div className="cp-modes grid grid-cols-3 gap-1 rounded-xl border bg-white p-1">
                {tabs.map((t) => (
                  <button
                    key={t.kind}
                    className={
                      "flex flex-col items-center justify-center gap-1 rounded-lg px-1 py-3 text-xs font-medium sm:flex-row sm:gap-2 sm:text-sm " +
                      (t.kind === kind ? "bg-teal-800 text-white" : "hover:bg-slate-100")
                    }
                    aria-pressed={kind === t.kind}
                    onClick={() => {
                      setKind(t.kind);
                      setSearch("");
                    }}
                  >
                    <t.icon size={17} />
                    {t.name}
                  </button>
                ))}
              </div>
              <p className="text-center text-sm font-medium">
                {tabs.find((t) => t.kind === kind)?.hint}
              </p>
              {kind === "mix" && (
                <div className="sticky top-0 z-10 bg-slate-50 py-1">{progress}</div>
              )}
              <div className="relative">
                <Search className="absolute left-3 top-3 size-5 text-slate-400" />
                <Input
                  className="h-11 bg-white pl-10"
                  aria-label="Buscar produto"
                  placeholder="Buscar por produto ou dosagem"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="cp-offers">
                {!visible.length && (
                  <p className="col-span-full rounded-xl border bg-white p-5 text-sm">
                    Nenhum produto encontrado.
                  </p>
                )}
                {visible.map((p) => {
                  const qty =
                    kind === "mix"
                      ? getQty(p.id)
                      : kind === "single"
                        ? (groups.find((g) => g.kind === "single" && g.rows[0]!.id === p.id)
                            ?.rows[0]?.qty ?? 0)
                        : groups.filter((g) => g.kind === "box" && g.rows[0]!.id === p.id).length;
                  return (
                    <article key={p.id} className="cp-offer" data-selected={qty > 0}>
                      <div className="cp-picture">
                        <ProductPicture product={p} kind={kind} />
                      </div>
                      <h3>{p.name}</h3>
                      <p>
                        {formatMoney((kind === "box" ? p.box : p.unit)!)}{" "}
                        <small>{kind === "box" ? "/ box" : "/ un."}</small>
                      </p>
                      <Stepper
                        value={qty}
                        name={p.name}
                        max={kind === "mix" ? Math.min(9, qty + 10 - units) : Infinity}
                        change={(d) => {
                          if (kind === "mix") changeMix(p.id, d);
                          else if (kind === "single") changeSingle(p.id, d);
                          else if (d > 0)
                            setGroups([...groups, { kind: "box", rows: [{ id: p.id, qty: 10 }] }]);
                          else {
                            const i = groups.findIndex(
                              (g) => g.kind === "box" && g.rows[0]!.id === p.id,
                            );
                            setGroups(groups.filter((_, j) => j !== i));
                          }
                        }}
                      />
                    </article>
                  );
                })}
              </div>
            </section>
          ) : (
            <form className={panel + " space-y-5"} onSubmit={place}>
              <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
                {fields.map(([key, label, autoComplete, wide]) => (
                  <label
                    key={key}
                    className={"grid gap-1 text-sm font-medium " + (wide ? "sm:col-span-2" : "")}
                  >
                    {label}
                    <Input
                      className="h-11"
                      type={key === "email" ? "email" : key === "telefone" ? "tel" : "text"}
                      name={key}
                      defaultValue={delivery.current[key] ?? ""}
                      required={key !== "complemento"}
                      maxLength={key === "estado" ? 2 : 200}
                      autoComplete={autoComplete}
                      inputMode={key === "cpf" || key === "cep" ? "numeric" : undefined}
                      onChange={(e) => {
                        const el = e.currentTarget;
                        if (key === "cpf") el.value = formatCpf(el.value);
                        if (key === "cep") el.value = formatCep(el.value);
                        if (key === "estado") el.value = el.value.toUpperCase();
                        delivery.current[key] = el.value;
                      }}
                    />
                  </label>
                ))}
              </fieldset>
              <p className="text-sm text-slate-600">
                Ao finalizar, o pedido será registrado e o WhatsApp abrirá com o resumo. Toque em
                Enviar para avisar a equipe.
              </p>
              {error && (
                <p role="alert" className="text-sm text-red-700">
                  {error}
                </p>
              )}
              <Button type="submit" className={primary + " w-full"} disabled={busy || !enabled}>
                <MessageCircle />
                {busy ? "Registrando…" : "Finalizar pedido e abrir WhatsApp"}
              </Button>
            </form>
          )}
          <div
            className={
              (checkout ? "order-first lg:order-last " : "") +
              "lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto"
            }
          >
            {cart}
          </div>
        </div>
      </div>
      {!checkout && (
        <a
          href="#resumo"
          className="cp-cart-bar fixed inset-x-0 bottom-0 z-20 mx-auto flex items-center justify-between gap-2 bg-teal-900 px-5 py-4 text-sm font-semibold text-white shadow-lg lg:hidden"
        >
          <span className="flex items-center gap-2">
            <ShoppingBag size={18} />
            {units ? "Ver pedido · Mix " + units + "/10" : "Ver pedido"}
          </span>
          <span className="flex items-center gap-2">
            {formatMoney(total)}
            <ArrowRight size={17} />
          </span>
        </a>
      )}
    </main>
  );
}

function Stepper({
  value,
  name,
  max = Infinity,
  change,
}: {
  value: number;
  name: string;
  max?: number;
  change: (delta: number) => void;
}) {
  if (!value)
    return (
      <button
        className="cp-add"
        aria-label={"Adicionar " + name}
        disabled={max <= 0}
        onClick={() => change(1)}
      >
        <Plus size={18} />
        Adicionar
      </button>
    );
  return (
    <div className="cp-step flex shrink-0 items-center rounded-lg border bg-white text-teal-900">
      <Button
        size="icon"
        variant="ghost"
        aria-label={"Diminuir " + name}
        disabled={!value}
        onClick={() => change(-1)}
      >
        <Minus />
      </Button>
      <span aria-live="polite" className="min-w-6 text-center text-sm font-semibold tabular-nums">
        {value}
      </span>
      <Button
        size="icon"
        variant="ghost"
        aria-label={"Adicionar " + name}
        disabled={value >= max}
        onClick={() => change(1)}
      >
        <Plus />
      </Button>
    </div>
  );
}
