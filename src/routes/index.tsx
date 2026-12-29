import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Link2, Loader2, LockKeyhole, LogOut, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WhatsappImport } from "@/components/WhatsappImport";
import { buildWhatsappOrder, type WhatsappDraft } from "@/lib/whatsapp-import";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import {
  deleteOrganizerExtraRequest,
  getOrganizerAccess,
  getOrganizerExtraRequests,
  loginOrganizer,
  logoutOrganizer,
} from "@/lib/organizer.functions";
import { fetchCep } from "@/lib/cep";
import { createClientPdf, downloadClientPdf } from "@/lib/client-pdf";
import { useCloudData } from "@/lib/cloud-store";
import { matchesClientSearch } from "@/lib/client-search";
import { groupOrdersByDate, orderCalendarDate, orderDeadline } from "@/lib/order-date";
import { formatCep, formatPhone, onlyDigits } from "@/lib/cpf";
import {
  brl, clientTotals, roundMixFee, roundTaxPerUnit, newClient, newRound, uid,
  type Client, type Data, type Product,
  chargeMessage,
} from "@/lib/store";

export const Route = createFileRoute("/")({
  loader: () => getOrganizerAccess(),
  head: () => ({
    meta: [
      { title: "Compras Coletivas — Pedidos e Entregas" },
      { name: "description", content: "Controle interno de produtos, pedidos por participante, taxas e entregas das compras coletivas." },
      { property: "og:title", content: "Compras Coletivas — Pedidos e Entregas" },
      { property: "og:description", content: "Controle interno de produtos, pedidos, taxas e entregas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

const input = "rounded-md border border-input bg-background px-2 py-1 text-sm outline-none focus:ring-2 focus:ring-ring";
const btn = "rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90";
const btnGhost = "rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted";

const toNum = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));

// Links de clientes pertencem à mesma instalação que os criou.
const clientLink = (token: string) => `${window.location.origin}/cadastro/${token}`;

const STATUS_TEXT: Record<string, string> = {
  loading: "Carregando…", saving: "Salvando…", saved: "Tudo salvo", error: "Não foi possível salvar", forbidden: "Sessão expirada",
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
    refetchOnWindowFocus: false,
  });
  const logout = useServerFn(logoutOrganizer);
  const [loggingOut, setLoggingOut] = useState(false);

  const markLoggedOut = () => {
    qc.setQueryData(["organizer-access"], { authenticated: false });
    qc.removeQueries({ queryKey: ["extra-requests"] });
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
        <Button variant="outline" size="sm" className="mt-4" onClick={() => void access.refetch()}>Tentar novamente</Button>
      </div>
    );
  }

  if (!access.data.authenticated) {
    return (
      <OrganizerGate
        onAuthenticated={async () => {
          await qc.cancelQueries({ queryKey: ["organizer-access"] });
          qc.setQueryData(["organizer-access"], { authenticated: true });
        }}
      />
    );
  }

  return <OrganizerPanel loggingOut={loggingOut} onLogout={() => void handleLogout()} onUnauthorized={markLoggedOut} />;
}

function OrganizerGate({
  onAuthenticated,
}: {
  onAuthenticated: () => Promise<void>;
}) {
  const login = useServerFn(loginOrganizer);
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
      const res = await login({ data: { password } });
      if (res.ok) {
        await onAuthenticated();
        return;
      }
      setError("Senha incorreta.");
    } catch {
      setError("Não foi possível concluir o acesso. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-12">
      <section className="w-full max-w-sm rounded-xl border border-border bg-card p-6 shadow-sm">
        <div className="mb-5 flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
            <LockKeyhole className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight">Acesso do organizador</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Digite a senha para abrir o painel de pedidos.
          </p>
        </div>

        <form className="space-y-4" onSubmit={(e) => void handleSubmit(e)}>
          <div className="space-y-1.5">
            <Label htmlFor="organizer-password">Senha</Label>
            <Input
              id="organizer-password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Digite a senha"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
            />
          </div>

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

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
  loggingOut,
  onLogout,
  onUnauthorized,
}: {
  loggingOut: boolean;
  onLogout: () => void;
  onUnauthorized: () => void;
}) {
  const { data, setData, status, retry } = useCloudData({ onUnauthorized });
  const [period, setPeriod] = useState("pendentes");
  const [newName, setNewName] = useState("");

  if (!data) return <p className="px-4 py-16 text-center text-sm text-muted-foreground">{status === "error" ? "Não foi possível carregar os dados. Recarregue a página." : "Carregando…"}</p>;
  const allClients = data.rounds.flatMap((round) => round.clients);
  const months = [...new Set(allClients.map((client) => client.createdAt ? orderCalendarDate(client.createdAt)?.slice(0, 7) : undefined).filter((month): month is string => Boolean(month)))].sort().reverse();
  const isDelivered = (client: Client) => client.items.length > 0 && client.items.every((item) => item.delivered);
  const pendingCount = allClients.filter((client) => !client.cancelled && !isDelivered(client)).length;
  const deliveredCount = allClients.filter((client) => !client.cancelled && isDelivered(client)).length;
  const cancelledCount = allClients.filter((client) => client.cancelled).length;
  const hasUndated = allClients.some((client) => !client.createdAt || !orderCalendarDate(client.createdAt));
  const addClient = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = newName.trim();
    if (!name) return;
    const client = newClient(name);
    const first = data.rounds[0] ?? newRound("Pedidos");
    const updated = { ...first, clients: [...first.clients, client] };
    setData({ ...data, rounds: data.rounds.length ? data.rounds.map((round, i) => i === 0 ? updated : round) : [updated] });
    setPeriod(orderCalendarDate(client.createdAt!)!.slice(0, 7));
    setNewName("");
  };

  const importClient = (draft: WhatsappDraft) => {
    const first = data.rounds[0] ?? newRound("Pedidos");
    const { client, products } = buildWhatsappOrder(draft, first.products);
    const updated = { ...first, products, clients: [...first.clients, client] };
    setData({ ...data, rounds: data.rounds.length ? data.rounds.map((round, i) => i === 0 ? updated : round) : [updated] });
    setPeriod(orderCalendarDate(client.createdAt!)!.slice(0, 7));
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pb-8">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-4 border-b border-border py-4">
        <div><h1 className="text-2xl font-semibold tracking-tight">Controle de pendências</h1><p className="text-sm text-muted-foreground">Pedidos organizados pela data de cadastro</p></div>
        <div className="flex items-center gap-2">
          <span className={`text-xs ${status === "error" ? "text-destructive" : "text-muted-foreground"}`}>
            {STATUS_TEXT[status]} {status === "error" && <button className="underline" onClick={() => void retry()}>Tentar de novo</button>}
          </span>
          <Button variant="outline" size="sm" disabled={loggingOut} onClick={onLogout}><LogOut className="h-4 w-4" />Sair</Button>
        </div>
      </header>
      <form className="mb-4 flex flex-wrap gap-2" onSubmit={addClient}>
        <Input className="min-w-48 flex-1" aria-label="Nome do novo cliente" placeholder="Nome do novo cliente" value={newName} onChange={(event) => setNewName(event.target.value)} />
        <Button type="submit">Adicionar pedido</Button>
      </form>
      <WhatsappImport onSave={importClient} />
      <nav className="mb-5 flex flex-wrap gap-2" aria-label="Períodos dos pedidos">
        <Button type="button" size="sm" variant={period === "pendentes" ? "default" : "outline"} onClick={() => setPeriod("pendentes")}>Pendentes ({pendingCount})</Button>
        <Button type="button" size="sm" variant={period === "entregues" ? "default" : "outline"} onClick={() => setPeriod("entregues")}>Entregues ({deliveredCount})</Button>
        <Button type="button" size="sm" variant={period === "cancelados" ? "default" : "outline"} onClick={() => setPeriod("cancelados")}>Cancelados ({cancelledCount})</Button>
        {months.map((month) => <Button key={month} type="button" size="sm" variant={period === month ? "default" : "outline"} onClick={() => setPeriod(month)}>{month.slice(5, 7)}/{month.slice(0, 4)}</Button>)}
        {hasUndated && <Button type="button" size="sm" variant={period === "sem-data" ? "default" : "outline"} onClick={() => setPeriod("sem-data")}>Sem data</Button>}
      </nav>
      {!data.rounds.length && <p className="text-sm text-muted-foreground">Nenhum pedido cadastrado.</p>}
      {data.rounds.map((round) => <RoundView key={round.id} data={data} setData={setData} roundId={round.id} period={period} onUnauthorized={onUnauthorized} />)}
    </div>
  );
}

function Products({ products, setProducts }: { products: Product[]; setProducts: (ps: Product[]) => void }) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const update = (id: string, patch: Partial<Product>) =>
    setProducts(products.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  return (
    <section>
      <form
        className="mb-4 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          setProducts([...products, { id: uid(), name: name.trim(), price: toNum(price) }]);
          setName(""); setPrice("");
        }}
      >
        <input className={`${input} flex-1`} placeholder="Nome do produto (ex: BPC-157 10mg)" value={name} onChange={(e) => setName(e.target.value)} />
        <input className={`${input} w-36`} placeholder="Preço (R$)" value={price} onChange={(e) => setPrice(e.target.value)} />
        <button className={btn}>Adicionar produto</button>
      </form>
      <div className="overflow-hidden rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-muted-foreground">
            <tr><th className="px-3 py-2">Produto</th><th className="px-3 py-2 w-48">Preço unitário (R$)</th><th className="px-3 py-2 w-28" title="O cliente pode pedir pelo link dele">Extra p/ cliente</th><th className="w-10" /></tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} className="border-t border-border">
                <td className="px-3 py-1.5"><input className={`${input} w-full border-transparent`} value={p.name} onChange={(e) => update(p.id, { name: e.target.value })} /></td>
                <td className="px-3 py-1.5">
                  <input className={`${input} w-full ${p.price == null ? "border-destructive" : ""}`} placeholder="a definir" defaultValue={p.price ?? ""} onBlur={(e) => update(p.id, { price: toNum(e.target.value) })} />
                </td>
                <td className="px-3 text-center"><input type="checkbox" className="h-4 w-4 accent-primary" aria-label={`${p.name} disponível como extra`} checked={!!p.extra} onChange={(e) => update(p.id, { extra: e.target.checked })} /></td>
                <td className="px-2">
                  <button title="Remover" className="text-muted-foreground hover:text-destructive" onClick={() => confirm(`Remover ${p.name}?`) && setProducts(products.filter((x) => x.id !== p.id))}>✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function RoundView({
  data,
  setData,
  roundId,
  period,
  onUnauthorized,
}: {
  data: Data;
  setData: (d: Data) => void;
  roundId: string;
  period: string;
  onUnauthorized: () => void;
}) {
  const round = data.rounds.find((r) => r.id === roundId);
  const [q, setQ] = useState("");
  const [orderFilter, setOrderFilter] = useState("");
  const [showProducts, setShowProducts] = useState(false);
  const [showSummary, setShowSummary] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [pdfError, setPdfError] = useState("");
  const qc = useQueryClient();
  const fetchExtraRequests = useServerFn(getOrganizerExtraRequests);
  const reqs = useQuery({
    queryKey: ["extra-requests"],
    refetchInterval: 20000,
    retry: false,
    queryFn: async () => {
      try {
        return await fetchExtraRequests();
      } catch (e) {
        if (e instanceof Error && e.message.includes("Acesso restrito")) onUnauthorized();
        throw e;
      }
    },
  });
  if (!round) return null;
  const selectedClients = round.clients.filter((c) => selected.includes(c.id));
  const setRound = (patch: Partial<typeof round>) =>
    setData({ ...data, rounds: data.rounds.map((r) => (r.id === roundId ? { ...r, ...patch } : r)) });
  const setClients = (fn: (c: Client[]) => Client[]) => setRound({ clients: fn(round.clients) });
  const updateClient = (c: Client) => setClients((cs) => cs.map((x) => {
    if (x.id !== c.id) return x;
    const delivered = c.items.length > 0 && c.items.every((item) => item.delivered);
    return { ...c, deliveredAt: delivered ? (x.deliveredAt ?? new Date().toISOString()) : undefined };
  }));

  const mixFee = roundMixFee(round);
  const taxPerUnit = roundTaxPerUnit(round);
  const totals = round.clients.map((c) => clientTotals(c, round.products, mixFee, taxPerUnit));
  const grand = totals.reduce((s, t) => s + t.total, 0);
  const clients = round.clients.filter((c) => {
    const date = c.createdAt ? orderCalendarDate(c.createdAt) : null;
    const delivered = c.items.length > 0 && c.items.every((item) => item.delivered);
    const inPeriod = period === "pendentes" ? (!c.cancelled && !delivered) : period === "entregues" ? (!c.cancelled && delivered) : period === "cancelados" ? Boolean(c.cancelled) : period === "sem-data" ? !date : date?.startsWith(period);
    const deadline = c.createdAt && c.deliveryBusinessDays ? orderDeadline(c.createdAt, c.deliveryBusinessDays) : null;
    const matchesStatus = !orderFilter || (orderFilter === "overdue" ? Boolean(deadline?.overdue && !delivered && !c.cancelled) : orderFilter === "confirmed" ? c.paymentStatus === "confirmed" : c.paymentStatus !== "confirmed");
    const query = q.trim().toLocaleLowerCase("pt-BR");
    const matchesProduct = Boolean(query) && c.items.some((item) => round.products.some((product) => product.id === item.productId && product.name.toLocaleLowerCase("pt-BR").includes(query)));
    return inPeriod && matchesStatus && (matchesClientSearch(c, q) || matchesProduct);
  }).sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }));
  const groups = groupOrdersByDate(clients);

  return (
    <section>
      <button
        className="mb-2 text-sm text-primary hover:underline"
        aria-expanded={showSummary}
        onClick={() => setShowSummary((v) => !v)}
      >
        {showSummary ? "▾ Ocultar resumo" : `▸ Mostrar resumo (${round.clients.length} clientes · ${brl(grand)})`}
      </button>
      {showSummary && (
      <>
      <div className="mb-4 flex flex-wrap gap-6 rounded-lg bg-muted px-4 py-3 text-sm">
        <span>{round.clients.length} clientes</span>
        <span>Total geral: <strong>{brl(grand)}</strong></span>
        <label className="flex items-center gap-1">Taxa de mix: R$
          <input className={`${input} w-20`} defaultValue={String(mixFee).replace(".", ",")} onBlur={(e) => { const v = toNum(e.target.value); if (v != null && !Number.isNaN(v)) setRound({ mixFee: v }); }} />
          por unidade (M)</label>
        <label className="flex items-center gap-1">Imposto: R$
          <input className={`${input} w-20`} placeholder="0,00" aria-label="Imposto por produto" defaultValue={round.taxPerUnit != null ? String(round.taxPerUnit).replace(".", ",") : ""} onBlur={(e) => { const v = toNum(e.target.value); if (v == null || !Number.isNaN(v)) setRound({ taxPerUnit: v ?? undefined }); }} />
          por produto</label>
        <label className="flex items-center gap-1">Chave PIX:
          <input className={`${input} w-48`} placeholder="CPF, e-mail, telefone…" aria-label="Chave PIX" defaultValue={round.pix ?? ""} onBlur={(e) => setRound({ pix: e.target.value.trim() || undefined })} />
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={!!round.extrasOpen} onChange={(e) => setRound({ extrasOpen: e.target.checked || undefined })} />
          Clientes podem pedir extras pelo link
        </label>
        <button className="ml-auto text-primary hover:underline" onClick={() => setShowProducts((v) => !v)}>
          {showProducts ? "Ocultar tabela de preços" : `Tabela de preços (${round.products.length} produtos)`}
        </button>
      </div>

      {showProducts && (
        <div className="mb-6 rounded-lg border border-border p-4">
          <h2 className="mb-3 text-sm font-semibold">Tabela de preços</h2>
          <Products products={round.products} setProducts={(ps) => setRound({ products: ps })} />
        </div>
      )}
      </>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input className="flex-1 min-w-48" aria-label="Buscar pedidos" placeholder="Buscar por nome, telefone, CPF ou produto…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={`${input} h-10`} aria-label="Filtrar por situação" value={orderFilter} onChange={(event) => setOrderFilter(event.target.value)}>
          <option value="">Todas as situações</option><option value="pending">Pagamento pendente</option><option value="confirmed">Pagamento confirmado</option><option value="overdue">Atrasados</option>
        </select>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3 border-y border-border py-3">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-primary" checked={clients.length > 0 && clients.every((c) => selected.includes(c.id))}
            onChange={(e) => setSelected(e.target.checked ? [...new Set([...selected, ...clients.map((c) => c.id)])] : selected.filter((id) => !clients.some((c) => c.id === id)))} />
          Selecionar todos{q ? " da busca" : ""}
        </label>
        <span className="text-sm text-muted-foreground">{selectedClients.length} selecionado(s)</span>
        <Button size="sm" disabled={!selectedClients.length} onClick={() => {
          setPdfError("");
          try { void downloadClientPdf(createClientPdf(selectedClients, round.products)).catch(() => setPdfError("Não foi possível baixar o PDF. Tente novamente.")); }
          catch { setPdfError("Não foi possível gerar o PDF. Tente novamente."); }
        }}><Download />Baixar PDF</Button>
        {selectedClients.length > 0 && <Button variant="ghost" size="sm" onClick={() => setSelected([])}>Limpar seleção</Button>}
        {pdfError && <span role="alert" className="text-sm text-destructive">{pdfError}</span>}
      </div>
      <div className="space-y-4">
        {[...groups].map(([date, dayClients]) => (
          <section key={date} className="space-y-3">
            <h2 className="font-semibold">{date === "sem-data" ? "Data não registrada" : date.split("-").reverse().join("/")}</h2>
            {dayClients.map((c) => (
          <ClientCard key={c.id} requests={(reqs.data ?? []).filter((x) => x.client_id === c.id)} onRequestsChanged={() => void qc.invalidateQueries({ queryKey: ["extra-requests"] })} onUnauthorized={onUnauthorized} client={c} products={round.products} pix={round.pix ?? ""} mixFee={mixFee} taxPerUnit={taxPerUnit} onChange={updateClient}
            selected={selected.includes(c.id)} onSelect={(checked) => setSelected(checked ? [...selected, c.id] : selected.filter((id) => id !== c.id))}
            onDelete={() => confirm(`Remover ${c.name}?`) && setClients((cs) => cs.filter((x) => x.id !== c.id))} />
            ))}
          </section>
        ))}
      </div>
    </section>
  );
}

function MoneyField({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
      {label}
      <input className={`${input} w-28`} placeholder="0,00" defaultValue={value ?? ""} onBlur={(e) => onChange(toNum(e.target.value))} />
    </label>
  );
}

type ExtraRequest = { id: string; client_id: string; product_id: string; qty: number };

function ShippingEditor({ client: c, onChange }: { client: Client; onChange: (c: Client) => void }) {
  const options = c.shippingOptions ?? [];
  const setOptions = (shippingOptions: NonNullable<Client["shippingOptions"]>) => onChange({ ...c, shippingOptions });
  const addOption = () => {
    if (!options.length) {
      // O frete já informado vira a primeira opção, sem ser cobrado duas vezes.
      onChange({ ...c, frete: null, shippingOptions: [{ id: uid(), name: "", price: c.frete }] });
      return;
    }
    setOptions([...options, { id: uid(), name: "", price: null }]);
  };
  const removeOption = (id: string) => {
    const removed = options.find((option) => option.id === id);
    if (options.length === 1) {
      // Ao voltar ao frete único, conserva o valor que estava na opção.
      onChange({ ...c, frete: removed?.price ?? null, shippingOptions: [] });
      return;
    }
    setOptions(options.filter((option) => option.id !== id));
  };

  return (
    <div className="mt-4 rounded-md border border-border p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">Frete e transportadoras</span>
        <button type="button" className="text-xs text-primary hover:underline" onClick={addOption}>+ Adicionar transportadora</button>
      </div>
      {!options.length ? (
        <MoneyField label="Frete único" value={c.frete} onChange={(v) => onChange({ ...c, frete: v })} />
      ) : (
        <div className="space-y-2">
          {options.map((option, index) => (
            <div key={option.id} className="flex flex-wrap items-center gap-2">
              <span className="w-7 text-xs font-medium text-muted-foreground">[{index + 1}]</span>
              <input
                className={`${input} min-w-40 flex-1`}
                aria-label={`Transportadora ${index + 1}`}
                placeholder="Nome da transportadora"
                value={option.name}
                onChange={(e) => setOptions(options.map((item) => item.id === option.id ? { ...item, name: e.target.value } : item))}
              />
              <input
                className={`${input} w-28`}
                aria-label={`Valor do frete ${index + 1}`}
                inputMode="decimal"
                placeholder="0,00"
                defaultValue={option.price ?? ""}
                onBlur={(e) => {
                  const value = toNum(e.target.value);
                  if (value == null || (Number.isFinite(value) && value >= 0)) {
                    setOptions(options.map((item) => item.id === option.id ? { ...item, price: value } : item));
                  } else {
                    e.target.value = option.price == null ? "" : String(option.price);
                  }
                }}
              />
              <button type="button" className="text-muted-foreground hover:text-destructive" aria-label={`Remover transportadora ${index + 1}`} title="Remover transportadora" onClick={() => removeOption(option.id)}>✕</button>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">Na cobrança, cada opção terá seu total calculado com os extras.</p>
        </div>
      )}
    </div>
  );
}

function ClientCard({ client: c, products, pix, mixFee, taxPerUnit, onChange, onDelete, selected, onSelect, requests, onRequestsChanged, onUnauthorized }: { requests: ExtraRequest[]; onRequestsChanged: () => void; onUnauthorized: () => void; pix: string; client: Client; products: Product[]; mixFee: number; taxPerUnit: number; onChange: (c: Client) => void; onDelete: () => void; selected: boolean; onSelect: (checked: boolean) => void }) {
  const t = clientTotals(c, products, mixFee, taxPerUnit);
  const removeExtraRequest = useServerFn(deleteOrganizerExtraRequest);
  const [pid, setPid] = useState(products[0]?.id ?? "");
  const [qty, setQty] = useState("1");
  const [type, setType] = useState<"L" | "M">("M");
  const [showAddr, setShowAddr] = useState(true);
  const [open, setOpen] = useState(false);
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
      onChange({ ...cur, rua: a.rua || cur.rua || "", bairro: a.bairro || cur.bairro || "", cidade: a.cidade || cur.cidade || "", estado: a.estado || cur.estado || "" });
      setCepMsg("");
    } catch { setCepMsg("Não foi possível buscar o CEP agora."); }
  };
  const copyLink = async () => {
    setLinkMsg("Gerando…");
    const { data: token, error } = await supabase.rpc("client_link_token", { _client_id: c.id });
    if (error || !token) {
      setLinkMsg("Aguarde salvar e tente de novo");
      return void setTimeout(() => setLinkMsg(""), 3000);
    }
    const link = clientLink(token);
    try { await navigator.clipboard.writeText(link); setLinkMsg("Link copiado!"); }
    catch { prompt(`Copie o link de ${c.name}:`, link); setLinkMsg(""); }
    setTimeout(() => setLinkMsg(""), 2500);
  };
  // Abre a conversa no WhatsApp já com a mensagem e o link pessoal da ficha.
  const openWhatsApp = async () => {
    const digits = onlyDigits(c.telefone ?? "");
    if (digits.length < 10) {
      setLinkMsg("Preencha o telefone com DDD");
      return void setTimeout(() => setLinkMsg(""), 3000);
    }
    setLinkMsg("Gerando…");
    const { data: token, error } = await supabase.rpc("client_link_token", { _client_id: c.id });
    if (error || !token) {
      setLinkMsg("Aguarde salvar e tente de novo");
      return void setTimeout(() => setLinkMsg(""), 3000);
    }
    const phone = digits.startsWith("55") ? digits : `55${digits}`;
    const msg = `Olá, ${c.name}! Aqui é da organização do pedido. Por favor, acesse o seu link para preencher o nome completo e o endereço de entrega e conferir os produtos do seu pedido: ${clientLink(token)}`;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
    setLinkMsg("");
  };
  const openCharge = () => {
    const digits = onlyDigits(c.telefone ?? "");
    if (digits.length < 10) return;
    const incompleteShipping = (c.shippingOptions ?? []).some((option) => !option.name.trim() || option.price == null || !Number.isFinite(option.price) || option.price < 0);
    if (incompleteShipping) {
      setLinkMsg("Complete transportadora e valor");
      return void setTimeout(() => setLinkMsg(""), 3000);
    }
    if (!pix && !confirm("A chave PIX desta compra não foi preenchida. Enviar mesmo assim?")) return;
    const phone = digits.startsWith("55") ? digits : `55${digits}`;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(chargeMessage(c, products, pix))}`, "_blank", "noopener");
  };
  const [reqMsg, setReqMsg] = useState("");
  const resolveRequest = async (rq: ExtraRequest, paid: boolean) => {
    const p = products.find((x) => x.id === rq.product_id);
    if (paid && !confirm(`Confirmar pagamento de ${rq.qty} × ${p?.name ?? "produto"}? O item entra no pedido de ${c.name}.`)) return;
    if (!paid && !confirm(`Recusar o pedido extra de ${p?.name ?? "produto"}?`)) return;
    try {
      await removeExtraRequest({ data: { id: rq.id } });
    } catch (e) {
      if (e instanceof Error && e.message.includes("Acesso restrito")) { onUnauthorized(); return; }
      setReqMsg("Não foi possível salvar. Tente de novo.");
      return;
    }
    setReqMsg("");
    if (paid) onChange({ ...c, items: [...c.items, { id: uid(), productId: rq.product_id, qty: rq.qty, type: "L", delivered: false, extra: true }] });
    onRequestsChanged();
  };
  const allDelivered = c.items.length > 0 && c.items.every((i) => i.delivered);
  const deliveredCount = c.items.filter((i) => i.delivered).length;
  const calendarDate = c.createdAt ? orderCalendarDate(c.createdAt) : null;
  const deadline = c.createdAt && c.deliveryBusinessDays ? orderDeadline(c.createdAt, c.deliveryBusinessDays, c.deliveredAt ? new Date(c.deliveredAt) : new Date()) : null;
  const displayDate = (date: string) => date.split("-").reverse().join("/");

  return (
    <div className={`rounded-lg border p-4 transition-colors ${allDelivered ? "border-delivered-border bg-delivered-soft" : "border-border bg-card"}`}>
      {!open ? (
        <div className="flex items-center gap-3">
          <input type="checkbox" className="h-4 w-4 accent-primary" aria-label={`Selecionar ${c.name} para PDF`} checked={selected} onChange={(e) => onSelect(e.target.checked)} />
          <button className="flex flex-1 items-center gap-2 text-left text-base font-semibold hover:text-primary" onClick={() => setOpen(true)}>
            <span className="text-muted-foreground">▸</span>{c.name || "(sem nome)"}
          </button>
          {c.cancelled && <span className="text-xs text-muted-foreground">Cancelado</span>}
          {deadline && <span className={`text-xs ${deadline.overdue && !allDelivered && !c.cancelled ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{deadline.overdue && !allDelivered && !c.cancelled ? "Atrasado · " : "Prazo: "}{displayDate(deadline.dueDate)}</span>}
          <button className="text-xs text-primary hover:underline" onClick={() => setOpen(true)}>Abrir ficha</button>
        </div>
      ) : <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <button title="Fechar ficha" className="text-muted-foreground hover:text-primary" onClick={() => setOpen(false)}>▾</button>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" className="h-4 w-4 accent-primary" aria-label={`Selecionar ${c.name} para PDF`} checked={selected} onChange={(e) => onSelect(e.target.checked)} />
          PDF
        </label>
        <input className="flex-1 bg-transparent text-base font-semibold outline-none" value={c.name} onChange={(e) => onChange({ ...c, name: e.target.value })} />
        <span className={`rounded-full border px-2 py-0.5 text-xs ${allDelivered ? "border-delivered-border bg-delivered font-medium text-delivered-foreground" : "border-border bg-muted text-muted-foreground"}`}>
          {allDelivered ? "Entregue" : `${deliveredCount}/${c.items.length} entregues`}
        </span>
        <button className={btnGhost} onClick={() => onChange({ ...c, items: c.items.map((i) => ({ ...i, delivered: !allDelivered })) })}>
          {allDelivered ? "Desmarcar todos" : "Marcar todos entregues"}
        </button>
        <button className="text-xs text-primary hover:underline" onClick={() => setOpen(false)}>Fechar ficha</button>
        <button title="Remover cliente" className="text-muted-foreground hover:text-destructive" onClick={onDelete}>✕</button>
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-3">
        <span className="text-xs text-muted-foreground">Pagamento: {c.paymentStatus === "confirmed" ? "confirmado" : "pendente"}</span>
        <button className={btnGhost} onClick={() => {
          if (c.cancelled) return;
          const next = c.paymentStatus === "confirmed" ? "pending" : "confirmed";
          if (confirm(next === "confirmed" ? "Confirmar o pagamento deste pedido?" : "Desfazer a confirmação do pagamento?")) onChange({ ...c, paymentStatus: next });
        }}>{c.paymentStatus === "confirmed" ? "Desfazer confirmação" : "Confirmar pagamento"}</button>
        <button className={btnGhost} onClick={() => {
          if (confirm(c.cancelled ? "Reativar este pedido?" : "Cancelar este pedido?")) onChange({ ...c, cancelled: !c.cancelled });
        }}>{c.cancelled ? "Reativar pedido" : "Cancelar pedido"}</button>
        <label className="flex items-center gap-2 text-xs">Código de rastreio <input className={`${input} w-36`} value={c.trackingCode ?? ""} onChange={(e) => onChange({ ...c, trackingCode: e.target.value })} /></label>
      </div>
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <span className="text-xs text-muted-foreground">Cadastro: {calendarDate ? displayDate(calendarDate) : "data não registrada"}</span>
        <label className="flex items-center gap-2 text-xs">Prazo combinado (dias úteis)
          <input type="number" min={1} max={1000} step={1} className={`${input} w-20`} value={c.deliveryBusinessDays ?? ""} onChange={(e) => {
            const value = e.target.value;
            if (!value) onChange({ ...c, deliveryBusinessDays: undefined });
            else if (/^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 1000) onChange({ ...c, deliveryBusinessDays: Number(value) });
          }} />
        </label>
        {deadline && <span className={`text-xs ${deadline.overdue && !allDelivered && !c.cancelled ? "font-semibold text-destructive" : "text-muted-foreground"}`}>
          Prazo: {displayDate(deadline.dueDate)} · {deadline.elapsed} dias úteis decorridos{!allDelivered && !c.cancelled && (deadline.overdue ? " · Atrasado" : ` · ${deadline.remaining} restantes`)}
        </span>}
        <button className="text-xs text-primary hover:underline" onClick={() => setShowAddr((v) => !v)}>
          {showAddr ? "▾ Ocultar endereço e CPF" : "▸ Mostrar endereço e CPF"}
        </button>
        <button className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs hover:bg-muted disabled:opacity-60" disabled={linkMsg === "Gerando…"} onClick={() => void copyLink()}>
          <Link2 className="h-3.5 w-3.5" />{linkMsg || "Copiar link do cliente"}
        </button>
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
        <button
          title="Abrir conversa no WhatsApp com a mensagem e o link da ficha"
          className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs hover:bg-muted disabled:opacity-60"
          disabled={linkMsg === "Gerando…" || onlyDigits(c.telefone ?? "").length < 10}
          onClick={() => void openWhatsApp()}
        >
          <MessageCircle className="h-3.5 w-3.5" />WhatsApp
        </button>
        <button
          title="Enviar cobrança (pedido, frete, extras, total e PIX) pelo WhatsApp"
          className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs hover:bg-muted disabled:opacity-60"
          disabled={onlyDigits(c.telefone ?? "").length < 10}
          onClick={openCharge}
        >
          <MessageCircle className="h-3.5 w-3.5" />Cobrar no WhatsApp
        </button>
        {c.enviadoEm && (
          <span className="rounded-full border border-delivered-border bg-delivered px-2 py-0.5 text-xs text-delivered-foreground">
            Enviado pelo cliente em {new Date(c.enviadoEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
          </span>
        )}
      </div>
      {showAddr && <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="flex min-w-0 flex-col gap-1 text-xs text-muted-foreground">E-mail<input className={`${input} w-full`} type="email" value={c.email ?? ""} onChange={(e) => onChange({ ...c, email: e.target.value })} /></label>
        <label className="flex min-w-0 flex-col gap-1 text-xs text-muted-foreground">Forma de pagamento<input className={`${input} w-full`} value={c.paymentMethod ?? ""} onChange={(e) => onChange({ ...c, paymentMethod: e.target.value })} /></label>
        {([
          ["nome_completo", "Nome completo (destinatário)", "text", "name"],
          ["cpf", "CPF", "numeric", "off"],
          ["cep", "CEP", "numeric", "postal-code"],
          ["rua", "Rua / Logradouro", "text", "address-line1"],
          ["numero", "Número", "text", "off"],
          ["bairro", "Bairro", "text", "off"],
          ["complemento", "Complemento", "text", "address-line2"],
          ["cidade", "Cidade", "text", "address-level2"],
          ["estado", "Estado / UF", "text", "address-level1"],
        ] as const).map(([field, label, inputMode, autoComplete]) => (
          <label key={field} className={`flex min-w-0 flex-col gap-1 text-xs text-muted-foreground ${field === "rua" || field === "nome_completo" ? "col-span-2" : ""}`}>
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
            {field === "cep" && cepMsg && <span role="status" className="text-xs">{cepMsg}</span>}
          </label>
        ))}
      </div>}

      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted-foreground">
          <tr><th className="w-10 py-1">Entr.</th><th>Produto</th><th className="w-16">Qtd</th><th className="w-20">Tipo</th><th className="w-28 text-right">Unit.</th><th className="w-24 text-right">Mix</th><th className="w-28 text-right">Subtotal</th><th className="w-8" /></tr>
        </thead>
        <tbody>
          {c.items.map((i) => {
            const p = products.find((x) => x.id === i.productId);
            const setItem = (patch: Partial<typeof i>) => onChange({ ...c, items: c.items.map((x) => (x.id === i.id ? { ...x, ...patch } : x)) });
            return (
              <tr key={i.id} className={`border-t border-border transition-colors ${i.delivered ? "bg-delivered text-delivered-foreground" : ""}`}>
                <td className="py-1.5"><input type="checkbox" className="h-4 w-4 accent-primary" checked={i.delivered} onChange={(e) => setItem({ delivered: e.target.checked })} /></td>
                <td className={i.delivered ? "line-through" : ""}>{p?.name ?? "Produto removido"}{i.extra && <span className="ml-1 rounded bg-muted px-1 text-xs text-muted-foreground no-underline">extra pago</span>}</td>
                <td><input key={i.qty} type="number" min={1} className={`${input} w-14`} defaultValue={i.qty} onFocus={(e) => e.target.select()} onBlur={(e) => { const n = Math.max(1, Math.floor(Number(e.target.value)) || 1); if (n !== i.qty) setItem({ qty: n }); else e.target.value = String(n); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} /></td>
                <td>
                  <select className={input} value={i.type} onChange={(e) => setItem({ type: e.target.value as "L" | "M" })}>
                    <option value="L">(L) Lote</option><option value="M">(M) Mix</option>
                  </select>
                </td>
                <td className="text-right">{p?.price == null ? <span className="text-destructive">a definir</span> : brl(p.price)}</td>
                <td className="text-right">{i.type === "M" ? brl(mixFee * i.qty) : "—"}</td>
                <td className="text-right">{p?.price == null ? "—" : brl(p.price * i.qty)}</td>
                <td className="text-right"><button className="text-muted-foreground hover:text-destructive" onClick={() => onChange({ ...c, items: c.items.filter((x) => x.id !== i.id) })}>✕</button></td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {requests.length > 0 && (
        <div className="mt-3 rounded-md border border-pending-border bg-pending-soft p-3">
          <p className="mb-2 text-sm font-semibold">Extras pedidos pelo cliente — aguardando pagamento</p>
          <ul className="space-y-1.5 text-sm">
            {requests.map((rq) => {
              const p = products.find((x) => x.id === rq.product_id);
              return (
                <li key={rq.id} className="flex flex-wrap items-center gap-2">
                  <span className="flex-1">{rq.qty} × {p?.name ?? "Produto removido"} {p?.price != null && <span className="text-muted-foreground">({brl(p.price * rq.qty)})</span>}</span>
                  <Button size="sm" onClick={() => void resolveRequest(rq, true)}>Confirmar pagamento</Button>
                  <Button size="sm" variant="ghost" onClick={() => void resolveRequest(rq, false)}>Recusar</Button>
                </li>
              );
            })}
          </ul>
          {reqMsg && <p role="alert" className="mt-1 text-xs text-destructive">{reqMsg}</p>}
        </div>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border pt-3">
        <select className={`${input} flex-1 min-w-40`} value={pid} onChange={(e) => setPid(e.target.value)}>
          {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <input type="number" min={1} className={`${input} w-16`} value={qty} onChange={(e) => setQty(e.target.value)} />
        <select className={input} value={type} onChange={(e) => setType(e.target.value as "L" | "M")}>
          <option value="L">(L) Lote</option><option value="M">(M) Mix</option>
        </select>
        <button className={btnGhost} onClick={() => pid && onChange({ ...c, items: [...c.items, { id: uid(), productId: pid, qty: Math.max(1, Number(qty) || 1), type, delivered: false }] })}>+ Adicionar item</button>
      </div>

      <ShippingEditor client={c} onChange={onChange} />

      <div className="mt-4 flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1 text-xs text-muted-foreground">
          Imposto ({t.unidades} × {brl(taxPerUnit)})
          <span className="rounded-md border border-border bg-muted px-2 py-1 text-sm font-medium text-foreground">{brl(t.imposto)}</span>
        </div>
        <div className="flex flex-col gap-1 text-xs text-muted-foreground">
          Total extras
          <span className="rounded-md border border-border bg-muted px-2 py-1 text-sm font-medium text-foreground">{brl(t.adicionalTotal)}</span>
        </div>
        <div className="flex flex-col gap-1 text-xs text-muted-foreground">
          Imposto + Frete + Adicional
          <span className="rounded-md border border-border bg-muted px-2 py-1 text-sm font-semibold text-foreground">{brl(t.cobrancas)}</span>
        </div>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Obs. adicional
          <input className={`${input} w-44`} value={c.adicionalNota} onChange={(e) => onChange({ ...c, adicionalNota: e.target.value })} />
        </label>
        <div className="ml-auto text-right text-sm">
          <div className="text-muted-foreground">Produtos {brl(t.produtos)} · Mix {brl(t.mix)}</div>
          <div className="text-muted-foreground">
            Imposto {brl(t.imposto)} + Frete {brl(c.frete ?? 0)} + Total extras {brl(t.adicionalTotal)} = <strong className="text-foreground">{brl(t.cobrancas)}</strong>
          </div>
          <div className="text-lg font-semibold">{brl(t.total)}</div>
          {t.pendentes > 0 && <div className="text-xs text-destructive">{t.pendentes} item(ns) sem preço</div>}
        </div>
      </div>
      </>}
    </div>
  );
}


