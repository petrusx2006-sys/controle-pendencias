import { InventoryPanel, ReleaseStock } from "@/components/Inventory";
import { OrderHistory } from "@/components/OrderHistory";
import type { Identity } from "@/lib/account";
import { appName, appIcon, brandMeta } from "@/lib/site-brand";
import { ProductImageEditor } from "@/components/ProductImageEditor";
import { OrderOverview, OrderRow } from "@/components/OrderOverview";
import { orderStatus, overview, type OrderEntry } from "@/lib/order-overview";
import { Receipts } from "@/components/Receipts";
import { OrderSettings } from "@/components/OrderSettings";
import { rememberProductAliases } from "@/lib/product-match";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState, useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Download,
  Link2,
  Loader2,
  LockKeyhole,
  MessageCircle,
  ArrowUp,
  ArrowDown,
  ArrowUpRight,
  CalendarDays,
  CheckCheck,
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  CloudCheck,
  CloudAlert,
  Eye,
  PackageOpen,
  Paperclip,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { WhatsappImport } from "@/components/WhatsappImport";
import { OrganizerMenu } from "@/components/OrganizerMenu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { saveProductCatalog } from "@/lib/product-catalog";
import { buildWhatsappOrder, type WhatsappDraft } from "@/lib/whatsapp-import";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Settings } from "@/components/Settings";
import {
  getOrganizerAccess,
  revokePersonalLink,
  loginOrganizer,
  logoutOrganizer,
} from "@/lib/organizer.functions";
import { fetchCep } from "@/lib/cep";
import { clientPdfData, createClientPdfFromData, downloadClientPdf } from "@/lib/client-pdf";
import { useCloudData } from "@/lib/cloud-store";
import { matchesClientSearch } from "@/lib/client-search";
import { groupOrdersByDate, orderCalendarDate, orderDateTimestamp } from "@/lib/order-date";
import { formatCep, formatPhone, onlyDigits } from "@/lib/cpf";
import {
  brl,
  lineTotal,
  newClient,
  newRound,
  uid,
  type Client,
  type Data,
  type Product,
} from "@/lib/store";

export const Route = createFileRoute("/")({
  loader: () => getOrganizerAccess(),
  head: () => ({
    links: [{ rel: "manifest", href: "/pendencias.webmanifest" }],
    meta: [
      ...brandMeta(appName, "Acesso privado ao painel de pedidos e entregas."),
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: Index,
});

const input =
  "rounded-md border border-input bg-background px-2 py-1 text-sm outline-none focus:ring-2 focus:ring-ring";
const btn =
  "rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90";
const btnGhost = "rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted";

const toNum = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));

const STATUS_TEXT: Record<string, string> = {
  loading: "Carregando…",
  saving: "Salvando…",
  saved: "Tudo salvo",
  error: "Não foi possível salvar",
  forbidden: "Sessão expirada",
  conflict: "Conflito de edição",
};

function Index() {
  const initialAccess = Route.useLoaderData();
  const qc = useQueryClient();
  const access = useQuery({
    queryKey: ["organizer-access"],
    queryFn: () => getOrganizerAccess(),
    initialData: initialAccess,
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: "always",
  });
  const logout = useServerFn(logoutOrganizer);
  const [loggingOut, setLoggingOut] = useState(false);

  const markLoggedOut = () => {
    qc.setQueryData(["organizer-access"], { authenticated: false });
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
      markLoggedOut();
      void qc.invalidateQueries({ queryKey: ["organizer-access"] });
    }
  };

  if (access.isLoading) {
    return <p className="px-4 py-16 text-center text-sm text-muted-foreground">Carregando…</p>;
  }

  if (access.isError || !access.data) {
    return (
      <div className="mx-auto max-w-sm px-4 py-16 text-center">
        <p className="text-sm text-destructive">Não foi possível verificar o acesso ao painel.</p>
        <Button variant="outline" size="sm" className="mt-4" onClick={() => void access.refetch()}>
          Tentar novamente
        </Button>
      </div>
    );
  }

  if (!access.data.authenticated) {
    return (
      <OrganizerGate
        onAuthenticated={async () => {
          await qc.cancelQueries({ queryKey: ["organizer-access"] });
          await access.refetch();
        }}
      />
    );
  }

  return (
    <OrganizerPanel
      key={access.data.user.username}
      user={access.data.user}
      loggingOut={loggingOut}
      onLogout={() => void handleLogout()}
      onUnauthorized={markLoggedOut}
    />
  );
}

function OrganizerGate({ onAuthenticated }: { onAuthenticated: () => Promise<void> }) {
  const login = useServerFn(loginOrganizer);
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (!password) {
      return setError("Digite a senha do organizador.");
    }

    setSubmitting(true);
    try {
      const res = await login({ data: { username, password } });
      if (res.ok) {
        await onAuthenticated();
        return;
      }
      setError(
        res.limited
          ? "Muitas tentativas de acesso. Aguarde 15 minutos."
          : "Usuário ou senha incorretos.",
      );
    } catch {
      setError("Não foi possível concluir o acesso. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="cp-login">
      <div className="cp-login-brand">
        <img src={appIcon} width={44} height={44} className="rounded-xl" alt="" /> {appName}
      </div>
      <section className="cp-login-card">
        <div className="mb-5 flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
            <LockKeyhole className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight">Acesso do organizador</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Entre com sua conta para abrir o painel de pedidos.
          </p>
        </div>

        <form className="space-y-4" onSubmit={(e) => void handleSubmit(e)}>
          <div className="space-y-1.5">
            <Label htmlFor="organizer-username">Usuário</Label>
            <Input
              id="organizer-username"
              name="username"
              autoComplete="username"
              required
              maxLength={64}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              onFocus={(event) => event.target.select()}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="organizer-password">Senha</Label>
            <Input
              id="organizer-password"
              name="password"
              type="password"
              autoComplete="current-password"
              maxLength={128}
              placeholder="Digite a senha"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Entrar
          </Button>
        </form>
      </section>
    </main>
  );
}

function OrganizerPanel({
  user,
  loggingOut,
  onLogout,
  onUnauthorized,
}: {
  user: Identity;
  loggingOut: boolean;
  onLogout: () => void;
  onUnauthorized: () => void;
}) {
  const { data, setData, deleteClient, status, retry } = useCloudData({
    username: user.username,
    onUnauthorized,
  });
  const [month, setMonth] = useState("");
  const [lastAddedId, setLastAddedId] = useState("");
  const [period, setPeriod] = useState("pendentes");
  const [section, setSection] = useState<"orders" | "products" | "inventory" | "shop" | "settings">(
    "orders",
  );
  const [clientOpen, setClientOpen] = useState(false);

  if (!data)
    return (
      <p className="px-4 py-16 text-center text-sm text-muted-foreground">
        {status === "error"
          ? "Não foi possível carregar os dados. Recarregue a página."
          : "Carregando…"}
      </p>
    );
  const allClients = data.rounds.flatMap((round) => round.clients);
  const pendingCount = allClients.filter((c) => orderStatus(c) === "pendentes").length;
  const unread = allClients.filter(
    (c) => c.online?.unread && orderStatus(c) === "pendentes",
  ).length;
  const title = {
    orders: "Pedidos",
    products: "Tabela de produtos",
    inventory: "Controle de estoque",
    settings: "Configurações",
    shop: "Pedidos pelo link",
  }[section];
  const addClient = (name: string, orderDate: string) => {
    if (!name || !orderDateTimestamp(orderDate)) return;
    const client = { ...newClient(name), orderDate };
    const first = data.rounds[0] ?? newRound("Pedidos");
    const updated = { ...first, clients: [...first.clients, client] };
    setData({
      ...data,
      rounds: data.rounds.length
        ? data.rounds.map((round, i) => (i === 0 ? updated : round))
        : [updated],
    });
    setLastAddedId(client.id);
    setMonth(orderDate.slice(0, 7));
    setPeriod("todos");
    setClientOpen(false);
    setSection("orders");
  };

  const importClient = (draft: WhatsappDraft, orderDate: string) => {
    if (!orderDateTimestamp(orderDate)) return;
    const first = data.rounds[0] ?? newRound("Pedidos");
    const result = buildWhatsappOrder(draft, first.products);
    const client = { ...result.client, orderDate };
    const { products } = result;
    const updated = { ...first, products, clients: [...first.clients, client] };
    const productAliases = rememberProductAliases(data.productAliases ?? {}, draft.items, products);
    setData({
      ...data,
      productAliases,
      rounds: data.rounds.length
        ? data.rounds.map((round, i) => (i === 0 ? updated : round))
        : [updated],
    });
    setLastAddedId(client.id);
    setMonth(orderDate.slice(0, 7));
    setPeriod("todos");
    setClientOpen(false);
    setSection("orders");
  };

  return (
    <div className="cp-app">
      <OrganizerMenu
        user={user}
        section={section}
        count={pendingCount}
        onLogout={onLogout}
        loggingOut={loggingOut || status === "saving"}
        onOrders={() => setSection("orders")}
        onAddClient={() => setClientOpen(true)}
        onProducts={() => setSection("products")}
        onInventory={() => setSection("inventory")}
        onShop={() => setSection("shop")}
        onSettings={() => setSection("settings")}
      />
      <main className="min-w-0 flex-1">
        <header className="cp-bar">
          <span className="cp-breadcrumb">
            Painel <ChevronRight size={14} />
          </span>
          <b>{title}</b>
          <div className="cp-sync" role="status">
            {status === "error" || status === "conflict" ? (
              <CloudAlert size={18} />
            ) : status === "saving" ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <CloudCheck size={18} />
            )}
            {STATUS_TEXT[status]}{" "}
            {status === "error" && (
              <button className="underline" onClick={() => void retry()}>
                Tentar de novo
              </button>
            )}
          </div>
          <span className="cp-today">
            <CalendarDays size={17} />
            {new Date()
              .toLocaleDateString("pt-BR", {
                timeZone: "America/Sao_Paulo",
                day: "2-digit",
                month: "short",
                year: "numeric",
              })
              .replaceAll(" de ", " ")
              .replace(".", "")}
          </span>
        </header>
        <div className="cp-content">
          {status === "conflict" && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-destructive bg-card p-4 text-sm"
            >
              <strong>Outra pessoa alterou ou excluiu uma ficha.</strong> O salvamento está pausado
              para proteger as alterações. Copie o que digitou antes de recarregar e confira o
              histórico.
              <Button
                variant="outline"
                className="mt-2 block"
                onClick={() => window.location.reload()}
              >
                Recarregar painel
              </Button>
            </div>
          )}
          <Dialog open={clientOpen} onOpenChange={setClientOpen}>
            <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Adicionar cliente</DialogTitle>
                <DialogDescription>
                  Digite o nome ou cole o formulário recebido pelo WhatsApp.
                </DialogDescription>
              </DialogHeader>
              <WhatsappImport
                rounds={data.rounds}
                onSave={importClient}
                onSaveName={addClient}
                products={(data.rounds[0]?.products ?? []).filter((product) => !product.archived)}
                aliases={data.productAliases ?? {}}
              />
            </DialogContent>
          </Dialog>
          {section !== "orders" && unread > 0 && (
            <div
              role="status"
              className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-950"
            >
              <strong>
                {unread === 1 ? "1 novo pedido pelo link" : unread + " novos pedidos pelo link"}
              </strong>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSection("orders");
                  setMonth("");
                  setPeriod("novos");
                }}
              >
                Ver novos pedidos
              </Button>
            </div>
          )}
          {section === "settings" ? (
            <Settings admin={user.admin} />
          ) : section === "shop" ? (
            <OrderSettings
              phone={data.orderPhone ?? ""}
              status={status}
              onSave={(orderPhone) => setData({ ...data, orderPhone })}
            />
          ) : section === "inventory" ? (
            <InventoryPanel products={data.rounds.flatMap((round) => round.products)} />
          ) : section === "products" ? (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-semibold">Tabela de produtos</h2>
                  <p className="text-sm text-muted-foreground">
                    Toque na miniatura para mudar a cor ou enviar uma imagem.
                  </p>
                </div>
                <Button type="button" variant="outline" onClick={() => setSection("orders")}>
                  Voltar aos pedidos
                </Button>
              </div>
              {(data.rounds.length ? data.rounds : [null]).map((round, index) => (
                <div key={round?.id ?? "new"} className="cp-products">
                  {data.rounds.length > 1 && (
                    <h3 className="mb-3 font-medium">
                      {index === 0 ? "Catálogo principal" : `Catálogo anterior: ${round?.name}`}
                    </h3>
                  )}
                  <Products
                    products={round?.products ?? []}
                    setProducts={(products) =>
                      setData(saveProductCatalog(data, round?.id ?? null, products))
                    }
                  />
                </div>
              ))}
            </section>
          ) : (
            <RoundView
              key={lastAddedId}
              data={data}
              stockDisabled={status !== "saved"}
              setData={setData}
              deleteClient={deleteClient}
              period={period}
              onPeriod={setPeriod}
              month={month}
              onMonth={setMonth}
              onAdd={() => setClientOpen(true)}
            />
          )}
        </div>
      </main>
    </div>
  );
}

function Products({
  products,
  setProducts,
}: {
  products: Product[];
  setProducts: (ps: Product[]) => void;
}) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [boxPrice, setBoxPrice] = useState("");
  const update = (id: string, patch: Partial<Product>) =>
    setProducts(products.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  return (
    <section>
      <form
        className="mb-4 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          setProducts([
            ...products,
            { id: uid(), name: name.trim(), price: toNum(price), boxPrice: toNum(boxPrice) },
          ]);
          setName("");
          setPrice("");
          setBoxPrice("");
        }}
      >
        <input
          className={`${input} flex-1`}
          aria-label="Nome do produto"
          placeholder="Nome do produto"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          className={`${input} w-36`}
          aria-label="Valor do box"
          placeholder="Box (10 un.) R$"
          value={boxPrice}
          onChange={(e) => setBoxPrice(e.target.value)}
        />
        <input
          className={`${input} w-36`}
          aria-label="Valor unitário"
          placeholder="Unitário (R$)"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
        <button className={btn}>Adicionar produto</button>
      </form>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Produto</th>
              <th className="px-3 py-2 w-48">Box (10 un.) (R$)</th>
              <th className="px-3 py-2 w-48">Preço unitário (R$)</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {products
              .filter((p) => !p.archived)
              .map((p) => (
                <tr key={p.id} className="border-t border-border">
                  <td className="px-3 py-1.5">
                    <div className="flex items-center gap-2">
                      <ProductImageEditor product={p} onSave={(art) => update(p.id, { art })} />
                      <input
                        aria-label="Nome cadastrado"
                        className={`${input} min-w-0 w-full border-transparent`}
                        value={p.name}
                        onChange={(e) => update(p.id, { name: e.target.value })}
                      />
                    </div>
                  </td>
                  <td className="px-3 py-1.5">
                    <input
                      className={`${input} w-full`}
                      placeholder="—"
                      defaultValue={p.boxPrice ?? ""}
                      onBlur={(e) => update(p.id, { boxPrice: toNum(e.target.value) })}
                    />
                  </td>
                  <td className="px-3 py-1.5">
                    <input
                      className={`${input} w-full ${p.price == null ? "border-destructive" : ""}`}
                      placeholder="a definir"
                      defaultValue={p.price ?? ""}
                      onBlur={(e) => update(p.id, { price: toNum(e.target.value) })}
                    />
                  </td>
                  <td className="px-2">
                    <button
                      title="Remover"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() =>
                        confirm(`Remover ${p.name}?`) &&
                        setProducts(products.filter((x) => x.id !== p.id))
                      }
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function RoundView({
  data,
  stockDisabled = false,
  setData,
  deleteClient,
  period,
  onPeriod,
  month = "",
  onMonth,
  onAdd,
}: {
  data: Data;
  stockDisabled?: boolean;
  setData: (d: Data) => void;
  deleteClient: (roundId: string, clientId: string) => void;
  period: string;
  onPeriod?: (p: string) => void;
  month?: string;
  onMonth?: (m: string) => void;
  onAdd?: () => void;
}) {
  const [q, setQ] = useState("");
  const [orderFilter, setOrderFilter] = useState("");
  const [showSummary, setShowSummary] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [pdfError, setPdfError] = useState("");
  const [page, setPage] = useState(1);
  const table = useRef<HTMLDivElement>(null);
  const [today, setToday] = useState(() => orderCalendarDate(new Date().toISOString()));
  useEffect(() => {
    const interval = window.setInterval(
      () => setToday(orderCalendarDate(new Date().toISOString())),
      60000,
    );
    return () => window.clearInterval(interval);
  }, []);
  const stats = useMemo(
    () => overview(data, today ? new Date(today + "T12:00:00Z") : new Date()),
    [data, today],
  );
  const { entries } = stats;
  const selectedEntries = entries.filter((e) => selected.includes(e.selectionKey));
  const updateClient = (roundId: string, client: Client) => {
    setData({
      ...data,
      rounds: data.rounds.map((round) =>
        round.id !== roundId
          ? round
          : {
              ...round,
              clients: round.clients.map((previous) => {
                if (previous.id !== client.id) return previous;
                const delivered = client.items.length > 0 && client.items.every((i) => i.delivered);
                return {
                  ...client,
                  deliveredAt: delivered
                    ? (previous.deliveredAt ?? new Date().toISOString())
                    : undefined,
                };
              }),
            },
      ),
    });
  };
  const query = q.trim().toLocaleLowerCase("pt-BR");
  const dated = entries.filter((e) => !month || (e.date?.slice(0, 7) ?? "sem-data") === month);
  const clients = dated
    .filter(({ client: c, round, status, tone, date }) => {
      const inPeriod =
        period === "todos" ||
        status === period ||
        (period === "novos" && status === "pendentes" && c.online?.unread) ||
        (period === "sem-data" ? !date : date?.startsWith(period));
      if (!inPeriod) return false;
      if (
        (orderFilter === "overdue" && tone !== "late") ||
        (orderFilter === "soon" && tone !== "soon")
      )
        return false;
      if (
        (orderFilter === "confirmed" && c.paymentStatus !== "confirmed") ||
        (orderFilter === "pending" && c.paymentStatus === "confirmed")
      )
        return false;
      return (
        matchesClientSearch(c, q) ||
        c.online?.code.toLowerCase().includes(query) ||
        c.items.some((item) =>
          (item.sale?.name ?? round.products.find((p) => p.id === item.productId)?.name)
            ?.toLocaleLowerCase("pt-BR")
            .includes(query),
        )
      );
    })
    .sort((a, b) => a.client.name.localeCompare(b.client.name, "pt-BR", { sensitivity: "base" }));
  const asc = period === "pendentes" || period === "novos";
  const groups = groupOrdersByDate(
    clients.map((entry) => ({ orderDate: entry.date ?? "", entry })),
    asc ? "asc" : "desc",
  );
  const ordered = [...groups.values()].flat().map((v) => v.entry);
  const size = 12;
  const pages = Math.max(1, Math.ceil(ordered.length / size));
  const current = Math.min(pages, page);
  const start = (current - 1) * size;
  const slice = ordered.slice(start, start + size);
  const go = (p: number) => {
    setPage(p);
    table.current?.scrollIntoView?.({ block: "start" });
  };
  function switchTo(value: string, filter = "", reset = false) {
    setPage(1);
    onPeriod?.(value);
    setOrderFilter(filter);
    if (reset) {
      onMonth?.("");
      setQ("");
    }
  }
  const selectAll = (
    <input
      type="checkbox"
      aria-label="Selecionar todos os pedidos filtrados"
      checked={clients.length > 0 && clients.every((e) => selected.includes(e.selectionKey))}
      onChange={(e) =>
        setSelected(
          e.target.checked
            ? [...new Set([...selected, ...clients.map((c) => c.selectionKey)])]
            : selected.filter((id) => !clients.some((c) => c.selectionKey === id)),
        )
      }
    />
  );
  const filters: Record<string, string> = {
    "": "Filtros",
    pending: "Pagamento pendente",
    confirmed: "Pagamento confirmado",
    overdue: "Atrasados",
    soon: "Perto do prazo",
  };
  const tabs = [
    ["pendentes", "Pendentes"],
    ["entregues", "Entregues"],
    ["cancelados", "Cancelados"],
  ] as const;
  return (
    <section>
      <div className="cp-heading">
        <div>
          <h1>Pedidos</h1>
          <p>Acompanhe os prazos, pagamentos e entregas.</p>
        </div>
        {onAdd && (
          <Button onClick={onAdd}>
            <Plus />
            Adicionar cliente
          </Button>
        )}
      </div>
      {showSummary && (
        <OrderOverview stats={stats} filter={(filter) => switchTo("pendentes", filter, true)} />
      )}
      <div className="cp-table" ref={table}>
        <nav className="cp-tabs" aria-label="Períodos dos pedidos">
          {tabs.map(([id, title]) => (
            <button key={id} aria-pressed={period === id} onClick={() => switchTo(id)}>
              {title}
              <b>{dated.filter((e) => e.status === id).length}</b>
            </button>
          ))}
          {month && (
            <button aria-pressed={period === "todos"} onClick={() => switchTo("todos")}>
              Todos <b>{dated.length}</b>
            </button>
          )}
          {(stats.unread > 0 || period === "novos") && (
            <button
              className="cp-new"
              aria-pressed={period === "novos"}
              onClick={() => switchTo("novos", "", true)}
            >
              <Link2 size={17} />
              {stats.unread === 1 ? "1 novo pelo link" : stats.unread + " novos pelo link"}
              <ArrowUpRight size={15} />
            </button>
          )}
        </nav>
        <div className="cp-filters">
          <label className="cp-search">
            <Search size={17} />
            <input
              type="search"
              aria-label="Buscar pedidos"
              placeholder="Buscar cliente, CPF, produto ou código"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <label className="cp-select">
            <CalendarDays size={16} />
            {!month
              ? "Todos os meses"
              : month === "sem-data"
                ? "Sem data"
                : month.slice(5) + "/" + month.slice(0, 4)}
            <ChevronDown size={15} />
            <select
              value={month}
              aria-label="Mês do pedido"
              onChange={(e) => {
                onMonth?.(e.target.value);
                setPage(1);
                if (period === "novos" || (period === "todos" && !e.target.value))
                  onPeriod?.("pendentes");
              }}
            >
              <option value="">Todos os meses</option>
              {stats.months.map((m) => (
                <option key={m} value={m}>
                  {m === "sem-data" ? "Sem data" : m.slice(5) + "/" + m.slice(0, 4)}
                </option>
              ))}
            </select>
          </label>
          <label className="cp-select">
            <SlidersHorizontal size={16} />
            {filters[orderFilter]}
            <select
              aria-label="Filtrar por situação"
              value={orderFilter}
              onChange={(e) => {
                setOrderFilter(e.target.value);
                setPage(1);
              }}
            >
              {Object.entries(filters).map(([v, label]) => (
                <option key={v} value={v}>
                  {v ? label : "Todas as situações"}
                </option>
              ))}
            </select>
          </label>
          <Button
            className="cp-download"
            title="Selecione as fichas para baixar o PDF"
            variant="outline"
            disabled={!selectedEntries.length}
            onClick={() => {
              setPdfError("");
              try {
                void downloadClientPdf(
                  createClientPdfFromData(
                    selectedEntries.flatMap(({ client, round }) =>
                      clientPdfData([client], round.products),
                    ),
                  ),
                ).catch(() => setPdfError("Não foi possível baixar o PDF. Tente novamente."));
              } catch {
                setPdfError("Não foi possível gerar o PDF. Tente novamente.");
              }
            }}
          >
            <Download /> Baixar PDF
            {selectedEntries.length > 0 && " (" + selectedEntries.length + ")"}
          </Button>
          {selectedEntries.length > 0 && (
            <button className="text-xs underline" onClick={() => setSelected([])}>
              Limpar seleção
            </button>
          )}
          {pdfError && (
            <span role="alert" className="text-sm text-destructive">
              {pdfError}
            </span>
          )}
        </div>
        <div className="cp-row cp-columns">
          {selectAll}
          <span>Cliente</span>
          <span>Data do pedido {asc ? <ArrowUp size={14} /> : <ArrowDown size={14} />}</span>
          <span>Prazo em dias úteis</span>
          <span>Pagamento</span>
          <span>Valor</span>
          <span />
        </div>
        {slice.map((entry, index) => {
          const { client, round, selectionKey, date } = entry;
          return (
            <div key={selectionKey}>
              {(index === 0 || date !== slice[index - 1]?.date) && (
                <h2 className="sr-only">
                  {date ? date.split("-").reverse().join("/") : "Data não registrada"}
                </h2>
              )}
              <ClientCard
                entry={entry}
                stockDisabled={stockDisabled}
                releases={data.inventory?.releases[client.id] ?? {}}
                onChange={(changed) => updateClient(round.id, changed)}
                selected={selected.includes(selectionKey)}
                onSelect={(checked) =>
                  setSelected(
                    checked
                      ? [...selected, selectionKey]
                      : selected.filter((id) => id !== selectionKey),
                  )
                }
                onDelete={() => {
                  if (
                    confirm(
                      `Excluir a ficha de ${client.name} e seus pedidos? Os dados de contato, links e comprovantes também serão removidos. Esta ação não pode ser desfeita.`,
                    )
                  )
                    deleteClient(round.id, client.id);
                }}
              />
            </div>
          );
        })}
        {!slice.length && (
          <div className="cp-empty">
            <PackageOpen size={30} />
            <strong>
              {entries.length ? "Nenhum pedido encontrado" : "Nenhum pedido cadastrado"}
            </strong>
            {entries.length > 0 ? (
              <button onClick={() => switchTo("pendentes", "", true)}>Voltar aos pendentes</button>
            ) : (
              <p>Adicione um cliente para registrar o primeiro pedido.</p>
            )}
          </div>
        )}
        <footer className="cp-footer">
          <span>
            {ordered.length
              ? "Mostrando " + (start + 1) + "–" + (start + slice.length) + " de " + ordered.length
              : "0"}{" "}
            {ordered.length === 1 ? "pedido" : "pedidos"}
          </span>
          {pages > 1 && (
            <div>
              <button
                aria-label="Página anterior"
                disabled={current === 1}
                onClick={() => go(current - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              {Array.from(
                { length: Math.min(5, pages) },
                (_, i) => Math.max(1, Math.min(pages - 4, current - 2)) + i,
              ).map((p) => (
                <button
                  key={p}
                  aria-current={current === p ? "page" : undefined}
                  onClick={() => go(p)}
                >
                  {p}
                </button>
              ))}
              <button
                aria-label="Próxima página"
                disabled={current === pages}
                onClick={() => go(current + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </footer>
      </div>
      <div className="cp-grand">
        <span>
          {entries.length} fichas · Total geral {brl(stats.total)}
        </span>
        <button aria-expanded={showSummary} onClick={() => setShowSummary((v) => !v)}>
          {showSummary ? "Ocultar resumo" : "Mostrar resumo"}
        </button>
      </div>
    </section>
  );
}

function ClientCard({
  entry,
  stockDisabled,
  releases,
  onChange,
  onDelete,
  selected,
  onSelect,
}: {
  entry: OrderEntry;
  stockDisabled: boolean;
  releases: Record<string, number>;
  onChange: (c: Client) => void;
  onDelete: () => void;
  selected: boolean;
  onSelect: (checked: boolean) => void;
}) {
  const {
    client: c,
    round: { products },
    deadline,
    date: calendarDate,
  } = entry;
  const t = entry;
  const [detail, setDetail] = useState<"data" | "items" | "pay" | "edit" | null>(null);
  const toggleDetail = (value: NonNullable<typeof detail>) =>
    setDetail(detail === value ? null : value);
  const [open, setOpen] = useState(false);
  const showAddr = detail === "data";
  const count = c.items.reduce((sum, item) => sum + item.qty, 0);
  const [pid, setPid] = useState(products.find((product) => !product.archived)?.id ?? "");
  const [qty, setQty] = useState("1");

  const [linkMsg, setLinkMsg] = useState("");
  const [cepMsg, setCepMsg] = useState("");
  // Ficha mais recente, para não perder o que foi digitado enquanto o CEP é buscado.
  const latest = useRef(c);
  latest.current = c;
  const lookupCep = async (cep: string) => {
    if (onlyDigits(cep).length !== 8) return setCepMsg("");
    setCepMsg("Buscando endereço…");
    try {
      const a = await fetchCep(cep);
      if (onlyDigits(latest.current.cep ?? "") !== onlyDigits(cep)) return;
      if (!a) return setCepMsg("CEP não encontrado. Preencha o endereço à mão.");
      const cur = latest.current;
      onChange({
        ...cur,
        rua: a.rua || cur.rua || "",
        bairro: a.bairro || cur.bairro || "",
        cidade: a.cidade || cur.cidade || "",
        estado: a.estado || cur.estado || "",
      });
      setCepMsg("");
    } catch {
      setCepMsg("Não foi possível buscar o CEP agora.");
    }
  };
  const revokeLink = useServerFn(revokePersonalLink);
  const busyLink = linkMsg === "Revogando…";
  const revoke = async () => {
    if (!confirm("Revogar o link pessoal antigo desta ficha? Ele deixará de funcionar.")) return;
    setLinkMsg("Revogando…");
    try {
      await revokeLink({ data: { clientId: c.id } });
      setLinkMsg("Link revogado");
    } catch {
      setLinkMsg("Erro ao revogar o link");
    }
    setTimeout(() => setLinkMsg(""), 3000);
  };
  // Abre uma conversa sem enviar mensagem automaticamente.
  const openWhatsApp = () => {
    const digits = onlyDigits(c.telefone ?? "");
    if (digits.length < 10) {
      setLinkMsg("Preencha o telefone com DDD");
      return void setTimeout(() => setLinkMsg(""), 3000);
    }
    const phone = digits.startsWith("55") && digits.length > 11 ? digits : `55${digits}`;
    const msg = `Olá, ${c.name}! Aqui é da organização China de Verdade. Precisamos falar com você sobre o seu pedido. Quando puder, entre em contato conosco, por favor.`;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  };
  const allDelivered = c.items.length > 0 && c.items.every((i) => i.delivered);
  const deliveredCount = c.items.filter((i) => i.delivered).length;
  const displayDate = (date: string) => date.split("-").reverse().join("/");

  return (
    <article
      className={
        "cp-order" + (open ? " is-open" : "") + (allDelivered && !c.cancelled ? " delivered" : "")
      }
    >
      <OrderRow
        entry={entry}
        open={open}
        toggle={() => {
          setOpen(!open);
          setDetail(null);
        }}
        selected={selected}
        onSelect={onSelect}
      />
      {open && (
        <div className="cp-detail">
          {c.online && (
            <div className="mb-3 flex flex-wrap items-center gap-3 rounded-md bg-muted p-2 text-sm">
              Pedido pelo link · {c.online.code}
              {c.online.unread && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onChange({ ...c, online: { ...c.online!, unread: false } })}
                >
                  Marcar como visto
                </Button>
              )}
            </div>
          )}

          <div className="cp-fields">
            <div>
              <strong>
                <Eye size={16} /> Dados do cliente
              </strong>
              <span>{c.nome_completo || c.name}</span>
              <span>{c.telefone || "Telefone não informado"}</span>
              <button aria-expanded={showAddr} onClick={() => toggleDetail("data")}>
                <Eye size={15} />
                {showAddr ? "Ocultar dados" : "Mostrar dados"}
              </button>
              {showAddr && (
                <div className="cp-subsection">
                  <div className="mb-3 flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-1 text-xs text-muted-foreground">
                      Telefone
                      <input
                        className={`${input} w-36 py-0.5 text-xs`}
                        inputMode="tel"
                        autoComplete="tel"
                        placeholder="(92) 98123-4567"
                        value={c.telefone ?? ""}
                        onChange={(e) => onChange({ ...c, telefone: formatPhone(e.target.value) })}
                      />
                    </label>
                    {c.enviadoEm && (
                      <span className="rounded-full border border-delivered-border bg-delivered px-2 py-0.5 text-xs text-delivered-foreground">
                        Enviado pelo cliente em{" "}
                        {new Date(c.enviadoEm).toLocaleString("pt-BR", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </span>
                    )}
                  </div>
                  <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <label className="flex min-w-0 flex-col gap-1 text-xs text-muted-foreground">
                      E-mail
                      <input
                        className={`${input} w-full`}
                        type="email"
                        value={c.email ?? ""}
                        onChange={(e) => onChange({ ...c, email: e.target.value })}
                      />
                    </label>

                    {(
                      [
                        ["nome_completo", "Nome completo (destinatário)", "text", "name"],
                        ["cpf", "CPF", "numeric", "off"],
                        ["cep", "CEP", "numeric", "postal-code"],
                        ["rua", "Rua / Logradouro", "text", "address-line1"],
                        ["numero", "Número", "text", "off"],
                        ["bairro", "Bairro", "text", "off"],
                        ["complemento", "Complemento", "text", "address-line2"],
                        ["cidade", "Cidade", "text", "address-level2"],
                        ["estado", "Estado / UF", "text", "address-level1"],
                      ] as const
                    ).map(([field, label, inputMode, autoComplete]) => (
                      <label
                        key={field}
                        className={`flex min-w-0 flex-col gap-1 text-xs text-muted-foreground ${field === "rua" || field === "nome_completo" ? "col-span-2" : ""}`}
                      >
                        {label}
                        <input
                          className={`${input} w-full min-w-0`}
                          inputMode={inputMode}
                          autoComplete={autoComplete}
                          value={c[field] ?? ""}
                          placeholder={field === "cep" ? "00000-000" : undefined}
                          onChange={(e) => {
                            if (field !== "cep") return onChange({ ...c, [field]: e.target.value });
                            const v = formatCep(e.target.value);
                            onChange({ ...c, cep: v });
                            void lookupCep(v);
                          }}
                        />
                        {field === "cep" && cepMsg && (
                          <span role="status" className="text-xs">
                            {cepMsg}
                          </span>
                        )}
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div>
              <strong>
                <PackageOpen size={16} /> Produtos do pedido
              </strong>
              <span>
                {count} {count === 1 ? "unidade" : "unidades"} · {deliveredCount} de{" "}
                {c.items.length} {c.items.length === 1 ? "item entregue" : "itens entregues"}
              </span>
              <ul className="cp-item-preview">
                {c.items.slice(0, 4).map((item) => (
                  <li key={item.id}>
                    <span>
                      {item.qty} ×{" "}
                      {item.sale?.name ??
                        products.find((p) => p.id === item.productId)?.name ??
                        "Produto removido"}
                      {Object.hasOwn(releases, item.id) && (
                        <small
                          className={
                            "block font-medium " +
                            ((releases[item.id] ?? 0) >= item.qty
                              ? "text-emerald-700"
                              : (releases[item.id] ?? 0) > 0
                                ? "text-amber-700"
                                : "text-muted-foreground")
                          }
                        >
                          {releases[item.id] ?? 0} de {item.qty} liberado(s)
                          {(releases[item.id] ?? 0) < item.qty
                            ? ` · faltam ${item.qty - (releases[item.id] ?? 0)}`
                            : " · concluído"}
                        </small>
                      )}
                    </span>
                    <span>
                      {lineTotal(
                        item,
                        products.find((p) => p.id === item.productId),
                      ) == null
                        ? "A definir"
                        : brl(
                            lineTotal(
                              item,
                              products.find((p) => p.id === item.productId),
                            )!,
                          )}
                    </span>
                  </li>
                ))}
                {c.items.length > 4 && <li>Mais {c.items.length - 4} item(ns)</li>}
                {!c.items.length && <li>Nenhum produto adicionado</li>}
              </ul>
              <button aria-expanded={detail === "items"} onClick={() => toggleDetail("items")}>
                <PackageOpen size={15} />
                {detail === "items" ? "Ocultar itens" : "Conferir itens"}
              </button>
              {detail === "items" && (
                <div className="cp-subsection">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[480px] text-sm">
                      <thead className="text-left text-xs text-muted-foreground">
                        <tr>
                          <th className="w-10 py-1">Entr.</th>
                          <th>Produto</th>
                          <th className="w-16">Qtd</th>
                          <th className="w-28 text-right">Unit.</th>
                          <th className="w-28 text-right">Subtotal</th>
                          <th className="w-8" />
                        </tr>
                      </thead>
                      <tbody>
                        {c.items.map((i) => {
                          const p = products.find((x) => x.id === i.productId);
                          const subtotal = lineTotal(i, p);
                          const tracked = Object.hasOwn(releases, i.id);
                          const released = releases[i.id] ?? 0;
                          const partial = tracked && released > 0 && released < i.qty;
                          const setItem = (patch: Partial<typeof i>) =>
                            onChange({
                              ...c,
                              items: c.items.map((x) =>
                                x.id === i.id
                                  ? {
                                      ...x,
                                      ...patch,
                                      ...(tracked && patch.qty !== undefined
                                        ? { delivered: released >= patch.qty }
                                        : {}),
                                    }
                                  : x,
                              ),
                            });
                          return (
                            <tr
                              key={i.id}
                              className={`border-t border-border transition-colors ${i.delivered ? "bg-delivered text-delivered-foreground" : partial ? "bg-amber-50 text-amber-950" : ""}`}
                            >
                              <td className="py-1.5">
                                <input
                                  type="checkbox"
                                  className="h-4 w-4 accent-primary"
                                  aria-label={
                                    "Marcar " +
                                    (i.sale?.name ?? p?.name ?? "produto") +
                                    " como entregue"
                                  }
                                  checked={i.delivered}
                                  disabled={tracked}
                                  title={
                                    tracked
                                      ? "Controlado pela liberação do estoque"
                                      : "Marcação manual não altera o estoque"
                                  }
                                  onChange={(e) => setItem({ delivered: e.target.checked })}
                                />
                              </td>
                              <td className={i.delivered ? "line-through" : ""}>
                                {i.sale && (
                                  <span className="block text-xs text-muted-foreground">
                                    {i.sale.kind === "single"
                                      ? "Avulso"
                                      : (i.sale.kind === "mix" ? "Box Mix " : "Box fechado ") +
                                        i.sale.group}
                                  </span>
                                )}
                                {i.sale?.name ?? p?.name ?? "Produto removido"}
                                {tracked && (
                                  <span className="block text-xs font-medium">
                                    {released} de {i.qty} liberado(s)
                                    {released < i.qty
                                      ? ` · faltam ${i.qty - released}`
                                      : " · concluído"}
                                  </span>
                                )}
                                {p?.archived && (
                                  <span className="text-destructive"> — conferir produto</span>
                                )}
                              </td>
                              <td>
                                <input
                                  key={i.qty}
                                  type="number"
                                  min={Math.max(1, released)}
                                  title={
                                    released ? `Mínimo: ${released} já liberado(s)` : undefined
                                  }
                                  className={`${input} w-14`}
                                  defaultValue={i.qty}
                                  onFocus={(e) => e.target.select()}
                                  onBlur={(e) => {
                                    const n = Math.max(
                                      1,
                                      released,
                                      Math.floor(Number(e.target.value)) || 1,
                                    );
                                    if (n !== i.qty) setItem({ qty: n });
                                    else e.target.value = String(n);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") e.currentTarget.blur();
                                  }}
                                />
                              </td>
                              <td className="text-right">
                                {i.sale ? (
                                  i.sale.kind === "box" ? (
                                    brl(i.sale.cents / 100) + " / box"
                                  ) : (
                                    brl(i.sale.cents / 100)
                                  )
                                ) : p?.price == null ? (
                                  <span className="text-destructive">a definir</span>
                                ) : (
                                  brl(p.price)
                                )}
                              </td>
                              <td className="text-right">
                                {subtotal == null ? "—" : brl(subtotal)}
                              </td>
                              <td className="text-right">
                                <button
                                  className="text-muted-foreground hover:text-destructive disabled:opacity-40"
                                  disabled={released > 0}
                                  title={
                                    released > 0
                                      ? "Devolva as unidades ao estoque antes de excluir"
                                      : "Excluir produto"
                                  }
                                  onClick={() =>
                                    onChange({ ...c, items: c.items.filter((x) => x.id !== i.id) })
                                  }
                                >
                                  ✕
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                    <select
                      className={`${input} flex-1 min-w-40`}
                      value={pid}
                      onChange={(e) => setPid(e.target.value)}
                    >
                      {products
                        .filter((p) => !p.archived)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      className={`${input} w-16`}
                      value={qty}
                      onChange={(e) => setQty(e.target.value)}
                    />
                    <button
                      className={btnGhost}
                      onClick={() =>
                        pid &&
                        onChange({
                          ...c,
                          items: [
                            ...c.items,
                            {
                              id: uid(),
                              productId: pid,
                              qty: Math.max(1, Number(qty) || 1),
                              delivered: false,
                            },
                          ],
                        })
                      }
                    >
                      + Adicionar item
                    </button>
                  </div>

                  <div className="mt-4 flex flex-wrap items-end gap-4">
                    <div className="ml-auto text-right text-sm">
                      <div className="text-lg font-semibold">{brl(t.total)}</div>
                      {t.pendentes > 0 && (
                        <div className="text-xs text-destructive">
                          {t.pendentes} item(ns) sem preço
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
            <div>
              <strong>
                <Paperclip size={16} /> Pagamento e entrega
              </strong>
              <span>Pagamento {c.paymentStatus === "confirmed" ? "confirmado" : "pendente"}</span>
              <span>
                {c.paymentMethod || "Forma a definir"} ·{" "}
                {t.pendentes ? "Valor parcial" : brl(t.total)}
              </span>
              <button aria-expanded={detail === "pay"} onClick={() => toggleDetail("pay")}>
                <Paperclip size={15} />
                {detail === "pay" ? "Ocultar pagamento" : "Pagamento e comprovantes"}
              </button>
              {detail === "pay" && (
                <div className="cp-subsection">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs text-muted-foreground">
                      Pagamento: {c.paymentStatus === "confirmed" ? "confirmado" : "pendente"}
                    </span>
                    <button
                      className={btnGhost}
                      onClick={() => {
                        if (c.cancelled) return;
                        const next = c.paymentStatus === "confirmed" ? "pending" : "confirmed";
                        if (
                          confirm(
                            next === "confirmed"
                              ? "Confirmar o pagamento deste pedido?"
                              : "Desfazer a confirmação do pagamento?",
                          )
                        )
                          onChange({ ...c, paymentStatus: next });
                      }}
                    >
                      {c.paymentStatus === "confirmed"
                        ? "Desfazer confirmação"
                        : "Confirmar pagamento"}
                    </button>
                    <label className="flex flex-col gap-1 text-xs">
                      Forma de pagamento
                      <input
                        className={input}
                        value={c.paymentMethod ?? ""}
                        onChange={(e) => onChange({ ...c, paymentMethod: e.target.value })}
                      />
                    </label>
                  </div>
                  <Receipts clientId={c.id} />
                </div>
              )}
            </div>
          </div>
          <div className="cp-actions">
            <button
              title="Entrar em contato com o cliente pelo WhatsApp"
              className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs hover:bg-muted disabled:opacity-60"
              disabled={onlyDigits(c.telefone ?? "").length < 10}
              onClick={openWhatsApp}
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp
            </button>
            <span className="flex-1" />
            <button aria-expanded={detail === "edit"} onClick={() => toggleDetail("edit")}>
              <Pencil size={15} />
              {detail === "edit" ? "Fechar edição" : "Editar ficha"}
            </button>
            <button
              className={btn}
              disabled={c.items.every((i) => Object.hasOwn(releases, i.id))}
              title="Os itens vinculados ao estoque são marcados automaticamente"
              onClick={() =>
                onChange({
                  ...c,
                  items: c.items.map((i) =>
                    Object.hasOwn(releases, i.id) ? i : { ...i, delivered: !allDelivered },
                  ),
                })
              }
            >
              <CheckCheck size={16} /> {allDelivered ? "Desmarcar todos" : "Marcar como entregue"}
            </button>
          </div>
          <div className="cp-dates">
            <label className="flex items-center gap-2 text-xs">
              Data do pedido
              <input
                type="date"
                className={input}
                value={calendarDate ?? ""}
                onChange={(event) => {
                  const date = event.target.value;
                  if (orderDateTimestamp(date)) onChange({ ...c, orderDate: date });
                }}
              />
            </label>
            <label className="flex items-center gap-2 text-xs">
              Prazo combinado (dias úteis)
              <input
                type="number"
                min={1}
                max={1000}
                step={1}
                className={`${input} w-20`}
                value={c.deliveryBusinessDays ?? ""}
                onChange={(e) => {
                  const value = e.target.value;
                  if (!value) onChange({ ...c, deliveryBusinessDays: undefined });
                  else if (/^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 1000)
                    onChange({ ...c, deliveryBusinessDays: Number(value) });
                }}
              />
            </label>
            {deadline && (
              <span
                className={`text-xs ${deadline.overdue && !allDelivered && !c.cancelled ? "font-semibold text-destructive" : "text-muted-foreground"}`}
              >
                Prazo: {displayDate(deadline.dueDate)} · {deadline.elapsed} dias úteis decorridos
                {!allDelivered &&
                  !c.cancelled &&
                  (deadline.overdue ? " · Atrasado" : ` · ${deadline.remaining} restantes`)}
              </span>
            )}
          </div>
          {detail === "edit" && (
            <div className="cp-subsection flex flex-wrap items-center gap-3">
              <label className="grid gap-1 text-xs">
                Nome do cliente
                <input
                  className={input}
                  value={c.name}
                  onChange={(e) => onChange({ ...c, name: e.target.value })}
                />
              </label>
              <button
                className={btnGhost}
                onClick={() => {
                  if (confirm(c.cancelled ? "Reativar este pedido?" : "Cancelar este pedido?"))
                    onChange({ ...c, cancelled: !c.cancelled });
                }}
              >
                {c.cancelled ? "Reativar pedido" : "Cancelar pedido"}
              </button>
              <label className="flex items-center gap-2 text-xs">
                Código de rastreio{" "}
                <input
                  className={`${input} w-36`}
                  value={c.trackingCode ?? ""}
                  onChange={(e) => onChange({ ...c, trackingCode: e.target.value })}
                />
              </label>
              <button
                className="rounded-md border px-2 py-0.5 text-xs text-destructive hover:bg-muted disabled:opacity-60"
                disabled={busyLink}
                onClick={() => void revoke()}
              >
                Revogar link pessoal
              </button>
              {linkMsg && (
                <span role="status" className="text-xs">
                  {linkMsg}
                </span>
              )}

              <Button type="button" variant="destructive" size="sm" onClick={onDelete}>
                Excluir ficha
              </Button>
            </div>
          )}
          <ReleaseStock client={c} products={products} disabled={stockDisabled} />
          <OrderHistory history={c.history ?? []} />
        </div>
      )}
    </article>
  );
}
