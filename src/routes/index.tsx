import { Receipts } from "@/components/Receipts";
import { OrderSettings } from "@/components/OrderSettings";
import { rememberProductAliases } from "@/lib/product-match";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Link2, Loader2, LockKeyhole, LogOut, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WhatsappImport } from "@/components/WhatsappImport";
import { OrganizerMenu } from "@/components/OrganizerMenu";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { saveProductCatalog } from "@/lib/product-catalog";
import { buildWhatsappOrder, type WhatsappDraft } from "@/lib/whatsapp-import";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Settings } from "@/components/Settings";
import {
  getOrganizerAccess,
  getPersonalLink, revokePersonalLink,
  loginOrganizer,
  logoutOrganizer,
} from "@/lib/organizer.functions";
import { fetchCep } from "@/lib/cep";
import { clientPdfData, createClientPdfFromData, downloadClientPdf } from "@/lib/client-pdf";
import { useCloudData } from "@/lib/cloud-store";
import { matchesClientSearch } from "@/lib/client-search";
import { groupOrdersByDate, orderDateOf, orderDateTimestamp, orderDeadline } from "@/lib/order-date";
import { formatCep, formatPhone, onlyDigits } from "@/lib/cpf";
import {
  brl, clientTotals, lineTotal, newClient, newRound, uid,
  type Client, type Data, type Product,
  chargeMessage,
} from "@/lib/store";

export const Route = createFileRoute("/")({
  loader: () => getOrganizerAccess(),
  head: () => ({
    meta: [
      { title: "Acesso do organizador" },
      { name: "robots", content: "noindex, nofollow" },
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
      setError(res.limited ? "Muitas tentativas de acesso. Aguarde 15 minutos." : "Senha incorreta.");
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
              autoComplete="current-password" maxLength={128}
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
  const { data, setData, deleteClient, status, retry } = useCloudData({ onUnauthorized });
  const [period, setPeriod] = useState("pendentes");
  const [section, setSection] = useState<"orders" | "products" | "shop" | "settings">("orders");
  const [clientOpen, setClientOpen] = useState(false);

  if (!data) return <p className="px-4 py-16 text-center text-sm text-muted-foreground">{status === "error" ? "Não foi possível carregar os dados. Recarregue a página." : "Carregando…"}</p>;
  const allClients = data.rounds.flatMap((round) => round.clients);
  const unread = allClients.filter(c => c.online?.unread && !c.cancelled && !c.items.every(item=>item.delivered)).length;
  const months = [...new Set(allClients.map((client) => orderDateOf(client)?.slice(0, 7)).filter((month): month is string => Boolean(month)))].sort().reverse();
  const isDelivered = (client: Client) => client.items.length > 0 && client.items.every((item) => item.delivered);
  const pendingCount = allClients.filter((client) => !client.cancelled && !isDelivered(client)).length;
  const deliveredCount = allClients.filter((client) => !client.cancelled && isDelivered(client)).length;
  const cancelledCount = allClients.filter((client) => client.cancelled).length;
  const hasUndated = allClients.some((client) => !orderDateOf(client));
  const addClient = (name: string, orderDate: string) => {
    if (!name || !orderDateTimestamp(orderDate)) return;
    const client = { ...newClient(name), orderDate };
    const first = data.rounds[0] ?? newRound("Pedidos");
    const updated = { ...first, clients: [...first.clients, client] };
    setData({ ...data, rounds: data.rounds.length ? data.rounds.map((round, i) => i === 0 ? updated : round) : [updated] });
    setPeriod(orderDate.slice(0, 7));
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
    setData({ ...data, productAliases, rounds: data.rounds.length ? data.rounds.map((round, i) => i === 0 ? updated : round) : [updated] });
    setPeriod(orderDate.slice(0, 7));
    setClientOpen(false);
    setSection("orders");
  };

  return (
    <div className="flex min-h-screen">
      <OrganizerMenu onOrders={() => setSection("orders")} onAddClient={() => setClientOpen(true)} onProducts={() => setSection("products")} onShop={() => setSection("shop")} onSettings={() => setSection("settings")} />
      <main className="mx-auto min-w-0 w-full max-w-6xl px-4 pb-8">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-4 border-b border-border py-4">
        <div><h1 className="text-2xl font-semibold tracking-tight">Controle de pendências</h1><p className="text-sm text-muted-foreground">Pedidos organizados pela data do pedido</p></div>
        <div className="flex items-center gap-2">
          <span className={`text-xs ${status === "error" ? "text-destructive" : "text-muted-foreground"}`}>
            {STATUS_TEXT[status]} {status === "error" && <button className="underline" onClick={() => void retry()}>Tentar de novo</button>}
          </span>
          <Button variant="outline" size="sm" disabled={loggingOut} onClick={onLogout}><LogOut className="h-4 w-4" />Sair</Button>
        </div>
      </header>
      <Dialog open={clientOpen} onOpenChange={setClientOpen}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader><DialogTitle>Adicionar cliente</DialogTitle><DialogDescription>Digite o nome ou cole o formulário recebido pelo WhatsApp.</DialogDescription></DialogHeader>
          <WhatsappImport onSave={importClient} onSaveName={addClient} products={(data.rounds[0]?.products ?? []).filter((product) => !product.archived)} aliases={data.productAliases ?? {}} />
        </DialogContent>
      </Dialog>
      {unread>0 && <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-950">
        <strong>{unread===1 ? "1 novo pedido pelo link" : unread+" novos pedidos pelo link"}</strong>
        <Button size="sm" variant="outline" onClick={()=>{setSection("orders");setPeriod("novos");}}>Ver novos pedidos</Button>
      </div>}
      {section === "settings" ? <Settings /> : section === "shop" ? <OrderSettings phone={data.orderPhone ?? ""} status={status} onSave={orderPhone=>setData({...data,orderPhone})}/> : section === "products" ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Tabela de produtos</h2><p className="text-sm text-muted-foreground">Cadastre produtos e preços para usar nos pedidos.</p></div><Button type="button" variant="outline" onClick={() => setSection("orders")}>Voltar aos pedidos</Button></div>
          {(data.rounds.length ? data.rounds : [null]).map((round, index) => (
            <div key={round?.id ?? "new"} className="rounded-lg border border-border p-4">
              {data.rounds.length > 1 && <h3 className="mb-3 font-medium">{index === 0 ? "Catálogo principal" : `Catálogo anterior: ${round?.name}`}</h3>}
              <Products products={round?.products ?? []} setProducts={(products) => setData(saveProductCatalog(data, round?.id ?? null, products))} />
            </div>
          ))}
        </section>
      ) : <>
      <nav className="mb-5 flex flex-wrap gap-2" aria-label="Períodos dos pedidos">
        <Button type="button" size="sm" variant={period === "pendentes" ? "default" : "outline"} onClick={() => setPeriod("pendentes")}>Pendentes ({pendingCount})</Button>
        <Button type="button" size="sm" variant={period === "entregues" ? "default" : "outline"} onClick={() => setPeriod("entregues")}>Entregues ({deliveredCount})</Button>
        <Button type="button" size="sm" variant={period === "cancelados" ? "default" : "outline"} onClick={() => setPeriod("cancelados")}>Cancelados ({cancelledCount})</Button>
        {(unread>0 || period==="novos") && <Button type="button" size="sm" variant={period==="novos"?"default":"outline"} onClick={()=>setPeriod("novos")}>Novos pelo link ({unread})</Button>}
        {months.map((month) => <Button key={month} type="button" size="sm" variant={period === month ? "default" : "outline"} onClick={() => setPeriod(month)}>{month.slice(5, 7)}/{month.slice(0, 4)}</Button>)}
        {hasUndated && <Button type="button" size="sm" variant={period === "sem-data" ? "default" : "outline"} onClick={() => setPeriod("sem-data")}>Sem data</Button>}
      </nav>
      {!data.rounds.length && <p className="text-sm text-muted-foreground">Nenhum pedido cadastrado.</p>}
      {data.rounds.length > 0 && <RoundView key={period === "novos" ? "novos" : "lista"} data={data} setData={setData} deleteClient={deleteClient} period={period} />}
      </>}
      </main>
    </div>
  );
}

function Products({ products, setProducts }: { products: Product[]; setProducts: (ps: Product[]) => void }) {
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
          setProducts([...products, { id: uid(), name: name.trim(), price: toNum(price), boxPrice: toNum(boxPrice) }]);
          setName(""); setPrice(""); setBoxPrice("");
        }}
      >
        <input className={`${input} flex-1`} placeholder="Nome do produto (ex: BPC-157 10mg)" value={name} onChange={(e) => setName(e.target.value)} />
        <input className={`${input} w-36`} placeholder="Box (10 un.) R$" value={boxPrice} onChange={(e) => setBoxPrice(e.target.value)} />
        <input className={`${input} w-36`} placeholder="Unitário (R$)" value={price} onChange={(e) => setPrice(e.target.value)} />
        <button className={btn}>Adicionar produto</button>
      </form>
      <div className="overflow-hidden rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-muted-foreground">
            <tr><th className="px-3 py-2">Produto</th><th className="px-3 py-2 w-48">Box (10 un.) (R$)</th><th className="px-3 py-2 w-48">Preço unitário (R$)</th><th className="w-10" /></tr>
          </thead>
          <tbody>
            {products.filter((p) => !p.archived).map((p) => (
              <tr key={p.id} className="border-t border-border">
                <td className="px-3 py-1.5"><input className={`${input} w-full border-transparent`} value={p.name} onChange={(e) => update(p.id, { name: e.target.value })} /></td>
                <td className="px-3 py-1.5"><input className={`${input} w-full`} placeholder="—" defaultValue={p.boxPrice ?? ""} onBlur={(e) => update(p.id, { boxPrice: toNum(e.target.value) })} /></td>
                <td className="px-3 py-1.5">
                  <input className={`${input} w-full ${p.price == null ? "border-destructive" : ""}`} placeholder="a definir" defaultValue={p.price ?? ""} onBlur={(e) => update(p.id, { price: toNum(e.target.value) })} />
                </td>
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

export function RoundView({
  data,
  setData,
  deleteClient,
  period,
}: {
  data: Data;
  setData: (d: Data) => void;
  deleteClient: (roundId: string, clientId: string) => void;
  period: string;
}) {
  const [q, setQ] = useState("");
  const [orderFilter, setOrderFilter] = useState("");
  const [showSummary, setShowSummary] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [pdfError, setPdfError] = useState("");
  const entries = data.rounds.flatMap((round) => round.clients.map((client) => ({
    client, round, selectionKey: JSON.stringify([round.id, client.id]),
  })));
  const selectedEntries = entries.filter(({ selectionKey }) => selected.includes(selectionKey));
  const updateClient = (roundId: string, client: Client) => {
    setData({ ...data, rounds: data.rounds.map((round) => round.id !== roundId ? round : {
      ...round, clients: round.clients.map((previous) => {
        if (previous.id !== client.id) return previous;
        const delivered = client.items.length > 0 && client.items.every((item) => item.delivered);
        return { ...client, deliveredAt: delivered ? (previous.deliveredAt ?? new Date().toISOString()) : undefined };
      }),
    }) });
  };

  const grand = entries.reduce((sum, { client, round }) => sum + clientTotals(client, round.products).total, 0);
  const clients = entries.filter(({ client: c, round }) => {
    const date = orderDateOf(c);
    const delivered = c.items.length > 0 && c.items.every((item) => item.delivered);
    const inPeriod = period === "novos" ? (c.online?.unread && !c.cancelled && !delivered) : period === "pendentes" ? (!c.cancelled && !delivered) : period === "entregues" ? (!c.cancelled && delivered) : period === "cancelados" ? Boolean(c.cancelled) : period === "sem-data" ? !date : date?.startsWith(period);
    const dateTimestamp = date ? orderDateTimestamp(date) : null;
    const deadline = dateTimestamp && c.deliveryBusinessDays ? orderDeadline(dateTimestamp, c.deliveryBusinessDays) : null;
    const matchesStatus = !orderFilter || (orderFilter === "overdue" ? Boolean(deadline?.overdue && !delivered && !c.cancelled) : orderFilter === "confirmed" ? c.paymentStatus === "confirmed" : c.paymentStatus !== "confirmed");
    const query = q.trim().toLocaleLowerCase("pt-BR");
    const matchesProduct = Boolean(query) && c.items.some((item) => (item.sale?.name ?? round.products.find(product=>product.id===item.productId)?.name)?.toLocaleLowerCase("pt-BR").includes(query));
    return inPeriod && matchesStatus && (matchesClientSearch(c, q) || matchesProduct || c.online?.code.toLowerCase().includes(query));
  }).sort((a, b) => a.client.name.localeCompare(b.client.name, "pt-BR", { sensitivity: "base" }));
  const groups = groupOrdersByDate(clients.map((entry) => ({ ...entry.client, entry })), period === "pendentes" || period === "novos" ? "asc" : "desc");

  return (
    <section>
      <button
        className="mb-2 text-sm text-primary hover:underline"
        aria-expanded={showSummary}
        onClick={() => setShowSummary((v) => !v)}
      >
        {showSummary ? "▾ Ocultar resumo" : `▸ Mostrar resumo (${entries.length} clientes · ${brl(grand)})`}
      </button>
      {showSummary && (
      <>
      <div className="mb-4 flex flex-wrap gap-6 rounded-lg bg-muted px-4 py-3 text-sm">
        <span>{entries.length} clientes</span>
        <span>Total geral: <strong>{brl(grand)}</strong></span>
      </div>

      </>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input className="flex-1 min-w-48" aria-label="Buscar pedidos" placeholder="Buscar por nome, telefone, CPF, produto ou código…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={`${input} h-10`} aria-label="Filtrar por situação" value={orderFilter} onChange={(event) => setOrderFilter(event.target.value)}>
          <option value="">Todas as situações</option><option value="pending">Pagamento pendente</option><option value="confirmed">Pagamento confirmado</option><option value="overdue">Atrasados</option>
        </select>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3 border-y border-border py-3">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-primary" checked={clients.length > 0 && clients.every(({ selectionKey }) => selected.includes(selectionKey))}
            onChange={(e) => setSelected(e.target.checked ? [...new Set([...selected, ...clients.map(({ selectionKey }) => selectionKey)])] : selected.filter((id) => !clients.some(({ selectionKey }) => selectionKey === id)))} />
          Selecionar todos{q ? " da busca" : ""}
        </label>
        <span className="text-sm text-muted-foreground">{selectedEntries.length} selecionado(s)</span>
        <Button size="sm" disabled={!selectedEntries.length} onClick={() => {
          setPdfError("");
          try { void downloadClientPdf(createClientPdfFromData(selectedEntries.flatMap(({ client, round }) => clientPdfData([client], round.products)))).catch(() => setPdfError("Não foi possível baixar o PDF. Tente novamente.")); }
          catch { setPdfError("Não foi possível gerar o PDF. Tente novamente."); }
        }}><Download />Baixar PDF</Button>
        {selectedEntries.length > 0 && <Button variant="ghost" size="sm" onClick={() => setSelected([])}>Limpar seleção</Button>}
        {pdfError && <span role="alert" className="text-sm text-destructive">{pdfError}</span>}
      </div>
      <div className="space-y-4">
        {[...groups].map(([date, dayClients]) => (
          <section key={date} className="space-y-3">
            <h2 className="font-semibold">{date === "sem-data" ? "Data não registrada" : date.split("-").reverse().join("/")}</h2>
            {dayClients.map(({ entry: { client, round, selectionKey } }) => (
          <ClientCard key={selectionKey} client={client} products={round.products} onChange={(changed) => updateClient(round.id, changed)}
            selected={selected.includes(selectionKey)} onSelect={(checked) => setSelected(checked ? [...selected, selectionKey] : selected.filter((id) => id !== selectionKey))}
            onDelete={() => { if (confirm(`Excluir a ficha de ${client.name} e seus pedidos? Os dados de contato, links e comprovantes também serão removidos. Esta ação não pode ser desfeita.`)) deleteClient(round.id, client.id); }} />
            ))}
          </section>
        ))}
      </div>
    </section>
  );
}

function ClientCard({ client: c, products, onChange, onDelete, selected, onSelect }: { client: Client; products: Product[]; onChange: (c: Client) => void; onDelete: () => void; selected: boolean; onSelect: (checked: boolean) => void }) {
  const t = clientTotals(c, products);
  const [pid, setPid] = useState(products.find((product) => !product.archived)?.id ?? "");
  const [qty, setQty] = useState("1");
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
  const issueLink = useServerFn(getPersonalLink);
  const revokeLink = useServerFn(revokePersonalLink);
  const busyLink = linkMsg === "Gerando…" || linkMsg === "Revogando…";
  const revoke = async () => {
    if (!confirm("Revogar o link pessoal desta ficha? O link antigo deixará de funcionar. Você poderá copiar um novo depois.")) return;
    setLinkMsg("Revogando…");
    try {
      await revokeLink({ data: { clientId: c.id } });
      setLinkMsg("Link revogado");
    } catch {
      setLinkMsg("Erro ao revogar o link");
    }
    setTimeout(() => setLinkMsg(""), 3000);
  };
  const copyLink = async () => {
    setLinkMsg("Gerando…");
    const token = await issueLink({data:{clientId:c.id}}).catch(()=>null);
    if (!token) {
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
    const token = await issueLink({data:{clientId:c.id}}).catch(()=>null);
    if (!token) {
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
    const phone = digits.startsWith("55") ? digits : `55${digits}`;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(chargeMessage(c, products))}`, "_blank", "noopener");
  };
  const allDelivered = c.items.length > 0 && c.items.every((i) => i.delivered);
  const deliveredCount = c.items.filter((i) => i.delivered).length;
  const calendarDate = orderDateOf(c);
  const dateTimestamp = calendarDate ? orderDateTimestamp(calendarDate) : null;
  const deadline = dateTimestamp && c.deliveryBusinessDays ? orderDeadline(dateTimestamp, c.deliveryBusinessDays, c.deliveredAt ? new Date(c.deliveredAt) : new Date()) : null;
  const displayDate = (date: string) => date.split("-").reverse().join("/");

  return (
    <div className={`rounded-lg border p-4 transition-colors ${allDelivered ? "border-delivered-border bg-delivered-soft" : "border-border bg-card"}`}>
      {!open ? (
        <div className="flex items-center gap-3">
          <input type="checkbox" className="h-4 w-4 accent-primary" aria-label={`Selecionar ${c.name} para PDF`} checked={selected} onChange={(e) => onSelect(e.target.checked)} />
          <button className="flex flex-1 items-center gap-2 text-left text-base font-semibold hover:text-primary" onClick={() => setOpen(true)}>
            <span className="text-muted-foreground">▸</span>{c.name || "(sem nome)"}
          </button>
          {c.online && <span className="rounded bg-teal-50 px-2 py-1 text-xs font-medium text-teal-900">{c.online.unread ? "Novo" : "Site"} · {c.online.code}</span>}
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
        <Button type="button" variant="destructive" size="sm" onClick={onDelete}>Excluir ficha</Button>
      </div>

      {c.online && <div className="mb-3 flex flex-wrap items-center gap-3 rounded-md bg-muted p-2 text-sm">
        Pedido pelo link · {c.online.code}
        {c.online.unread && <Button variant="outline" size="sm" onClick={()=>onChange({...c,online:{...c.online!,unread:false}})}>Marcar como visto</Button>}
      </div>}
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
      <Receipts clientId={c.id} />
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs">Data do pedido
          <input type="date" className={input} value={calendarDate ?? ""} onChange={(event) => {
            const date = event.target.value;
            if (orderDateTimestamp(date)) onChange({ ...c, orderDate: date });
          }} />
        </label>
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
        <button className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs hover:bg-muted disabled:opacity-60" disabled={busyLink} onClick={() => void copyLink()}>
          <Link2 className="h-3.5 w-3.5" />{linkMsg || "Copiar link do cliente"}
        </button>
        <button className="rounded-md border px-2 py-0.5 text-xs text-destructive hover:bg-muted disabled:opacity-60" disabled={busyLink} onClick={() => void revoke()}>Revogar link pessoal</button>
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
          disabled={busyLink || onlyDigits(c.telefone ?? "").length < 10}
          onClick={() => void openWhatsApp()}
        >
          <MessageCircle className="h-3.5 w-3.5" />WhatsApp
        </button>
        <button
          title="Enviar cobrança (pedido e total) pelo WhatsApp"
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
          <tr><th className="w-10 py-1">Entr.</th><th>Produto</th><th className="w-16">Qtd</th><th className="w-28 text-right">Unit.</th><th className="w-28 text-right">Subtotal</th><th className="w-8" /></tr>
        </thead>
        <tbody>
          {c.items.map((i) => {
            const p = products.find((x) => x.id === i.productId);
            const subtotal = lineTotal(i,p);
            const setItem = (patch: Partial<typeof i>) => onChange({ ...c, items: c.items.map((x) => (x.id === i.id ? { ...x, ...patch } : x)) });
            return (
              <tr key={i.id} className={`border-t border-border transition-colors ${i.delivered ? "bg-delivered text-delivered-foreground" : ""}`}>
                <td className="py-1.5"><input type="checkbox" className="h-4 w-4 accent-primary" checked={i.delivered} onChange={(e) => setItem({ delivered: e.target.checked })} /></td>
                <td className={i.delivered ? "line-through" : ""}>{i.sale && <span className="block text-xs text-muted-foreground">{i.sale.kind==="single"?"Avulso":(i.sale.kind==="mix"?"Box Mix ":"Box fechado ")+i.sale.group}</span>}{i.sale?.name ?? p?.name ?? "Produto removido"}{p?.archived && <span className="text-destructive"> — conferir produto</span>}</td>
                <td><input key={i.qty} type="number" min={1} className={`${input} w-14`} defaultValue={i.qty} onFocus={(e) => e.target.select()} onBlur={(e) => { const n = Math.max(1, Math.floor(Number(e.target.value)) || 1); if (n !== i.qty) setItem({ qty: n }); else e.target.value = String(n); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} /></td>
                <td className="text-right">{i.sale ? (i.sale.kind==="box" ? brl(i.sale.cents/100)+" / box" : brl(i.sale.cents/100)) : p?.price == null ? <span className="text-destructive">a definir</span> : brl(p.price)}</td>
                <td className="text-right">{subtotal == null ? "—" : brl(subtotal)}</td>
                <td className="text-right"><button className="text-muted-foreground hover:text-destructive" onClick={() => onChange({ ...c, items: c.items.filter((x) => x.id !== i.id) })}>✕</button></td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border pt-3">
        <select className={`${input} flex-1 min-w-40`} value={pid} onChange={(e) => setPid(e.target.value)}>
          {products.filter((p) => !p.archived).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <input type="number" min={1} className={`${input} w-16`} value={qty} onChange={(e) => setQty(e.target.value)} />
        <button className={btnGhost} onClick={() => pid && onChange({ ...c, items: [...c.items, { id: uid(), productId: pid, qty: Math.max(1, Number(qty) || 1), delivered: false }] })}>+ Adicionar item</button>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-4">
        <div className="ml-auto text-right text-sm">
          <div className="text-lg font-semibold">{brl(t.total)}</div>
          {t.pendentes > 0 && <div className="text-xs text-destructive">{t.pendentes} item(ns) sem preço</div>}
        </div>
      </div>
      </>}
    </div>
  );
}


