import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, LockKeyhole, MapPin, PackageCheck, ShieldCheck } from "lucide-react";
import { useEffect, useState, type ComponentProps, type FormEvent } from "react";
import logo from "@/assets/conexao-china-logo.png.asset.json";
import shareLogo from "@/assets/cadastro-entrega.jpg.asset.json";
import { Button } from "@/components/ui/button";
import { usesConexaoChinaTheme } from "@/lib/client-theme";
import { supabase } from "@/integrations/supabase/client";
import { formatCep, formatCpf, isValidCpf, onlyDigits } from "@/lib/cpf";

export const Route = createFileRoute("/cadastro/$token")({
  head: () => ({
    meta: [
      { title: "Cadastro para entrega" },
      { name: "description", content: "Cadastro para entrega" },
      { property: "og:title", content: "Cadastro para entrega" },
      { property: "og:description", content: "Cadastro para entrega" },
      { property: "og:image", content: `https://controlerateios.lovable.app${shareLogo.url}` },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "Logo" },
      { name: "twitter:image", content: `https://controlerateios.lovable.app${shareLogo.url}` },
      { name: "twitter:title", content: "Cadastro para entrega" },
      { name: "twitter:description", content: "Cadastro para entrega" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Cadastro,
});

type Row = {
  round_name: string; client_id: string; client_name: string; items: { name: string; qty: number }[];
  nome_completo: string; cpf: string; cep: string; rua: string; numero: string; complemento: string; bairro: string; cidade: string; estado: string;
  submitted_at: string | null;
};

const input = "w-full rounded-md border border-input bg-secondary/45 px-3 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-gold focus:ring-2 focus:ring-gold/25";
const legacyInput = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring";

function BrandHeader() {
  return (
    <header className="mb-8 flex flex-col items-center text-center">
      <div className="relative">
        <div aria-hidden="true" className="absolute inset-3 rounded-full bg-primary/45 blur-2xl" />
        <img
          src={logo.url}
          alt="China De Verdade"
          className="client-logo relative size-36 rounded-full sm:size-40"
          width={640}
          height={640}
        />
      </div>
      <p className="mt-5 text-[0.65rem] font-semibold uppercase tracking-[0.3em] text-gold">Compra coletiva</p>
      <h1 className="mt-2 font-display text-3xl font-semibold tracking-wide text-foreground sm:text-4xl">Cadastro para entrega</h1>
      <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="size-4 text-gold" aria-hidden="true" />
        <span>Ambiente individual e seguro</span>
      </div>
    </header>
  );
}

function Cadastro() {
  const { token } = Route.useParams();
  const q = useQuery({
    queryKey: ["client-by-token", token],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("client_by_token", { _token: token });
      if (error) throw error;
      return ((data ?? []) as unknown as Row[])[0] ?? null;
    },
  });
  const branded = q.data ? usesConexaoChinaTheme(q.data.round_name) : false;

  return (
    <main className={branded ? "client-theme min-h-screen px-4 py-8 sm:py-12" : "min-h-screen bg-background px-4 py-8 text-foreground"}>
      <div className="mx-auto max-w-xl">
        {branded ? <BrandHeader /> : <h1 className="text-2xl font-semibold tracking-tight">Cadastro para entrega</h1>}
        <p className={branded ? "mx-auto mb-7 max-w-md text-center text-sm leading-6 text-muted-foreground" : "mt-1 text-sm text-muted-foreground"}>
          Confira seu pedido e informe seu CPF e endereço. Este link é só seu — não compartilhe.
        </p>
        {q.isLoading && (
          <div className={branded ? "client-panel rounded-xl p-6 text-center text-sm text-muted-foreground" : "mt-6 text-sm text-muted-foreground"} role="status">
            Carregando seus dados…
          </div>
        )}
        {q.isError && (
          <p role="alert" className={branded ? "client-panel rounded-xl p-5 text-sm text-destructive" : "mt-6 text-sm text-destructive"}>
            Não foi possível carregar. Recarregue a página.
          </p>
        )}
        {q.isSuccess && !q.data && (
          <div className={branded ? "client-panel rounded-xl p-6 text-center" : "mt-6 rounded-md bg-muted px-4 py-3 text-sm"}>
            {branded && <LockKeyhole className="mx-auto mb-3 size-7 text-gold" aria-hidden="true" />}
            <h2 className={branded ? "font-display text-lg font-semibold" : "font-semibold"}>Link não encontrado</h2>
            <p className={branded ? "mt-2 text-sm leading-6 text-muted-foreground" : "mt-1"}>Confira se copiou o link inteiro ou peça um novo à organização.</p>
          </div>
        )}
        {q.data && <ContactForm row={q.data} token={token} branded={branded} />}
        {q.data && <ExtrasForm token={token} branded={branded} />}
        {branded && (
          <footer className="mt-10 flex flex-col items-center gap-2 border-t border-border pt-6 text-center text-[0.65rem] uppercase tracking-[0.18em] text-muted-foreground">
            <span className="font-display text-xs tracking-[0.2em] text-gold">China De Verdade</span>
            <span>Compra Coletiva</span>
          </footer>
        )}
      </div>
    </main>
  );
}

type Fields = { nome: string; cpf: string; cep: string; rua: string; numero: string; complemento: string; bairro: string; cidade: string; estado: string };

function ContactForm({ row, token, branded }: { row: Row; token: string; branded: boolean }) {
  const qc = useQueryClient();
  const initial = (): Fields => ({
    nome: row.nome_completo, cpf: row.cpf, cep: row.cep, rua: row.rua, numero: row.numero,
    complemento: row.complemento, bairro: row.bairro, cidade: row.cidade, estado: row.estado,
  });
  const [f, setF] = useState<Fields>(initial);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [cepMsg, setCepMsg] = useState("");
  useEffect(() => { setF(initial()); }, [row.client_id]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: keyof Fields, v: string) => setF((s) => ({ ...s, [k]: v }));

  const lookupCep = async (cep: string) => {
    const d = onlyDigits(cep);
    if (d.length !== 8) return;
    setCepMsg("Buscando endereço…");
    try {
      const r = (await (await fetch(`https://viacep.com.br/ws/${d}/json/`)).json()) as { erro?: boolean; logradouro?: string; bairro?: string; localidade?: string; uf?: string };
      if (r.erro) return setCepMsg("CEP não encontrado. Preencha o endereço manualmente.");
      setF((s) => ({ ...s, rua: r.logradouro || s.rua, bairro: r.bairro || s.bairro, cidade: r.localidade || s.cidade, estado: r.uf || s.estado }));
      setCepMsg("");
    } catch { setCepMsg(""); }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr("");
    if (f.nome.trim().split(/\s+/).length < 2) return setErr("Escreva seu nome completo (nome e sobrenome).");
    if (!isValidCpf(f.cpf)) return setErr("Confira o CPF: os números não conferem.");
    if (onlyDigits(f.cep).length !== 8) return setErr("O CEP precisa ter 8 números.");
    setBusy(true);
    const { error } = await supabase.rpc("submit_contact_by_token", {
      _token: token, _nome_completo: f.nome.trim(), _cpf: formatCpf(f.cpf), _cep: formatCep(f.cep), _rua: f.rua, _numero: f.numero,
      _complemento: f.complemento, _bairro: f.bairro, _cidade: f.cidade, _estado: f.estado.toUpperCase(),
    });
    setBusy(false);
    if (error) return setErr(error.message.includes("nome") ? "Preencha o nome completo." : error.message.includes("Preencha") ? "Preencha todos os campos do endereço." : "Não foi possível enviar. Confira os dados e tente de novo.");
    setDone(true);
    void qc.invalidateQueries({ queryKey: ["client-by-token", token] });
  };

  if (done) {
    return (
      <div className={branded ? "client-panel rounded-xl border-delivered-border bg-delivered-soft p-7 text-center" : "mt-6 rounded-lg border border-delivered-border bg-delivered-soft p-6 text-center"}>
        {branded && <CheckCircle2 className="mx-auto mb-4 size-10 text-delivered-foreground" aria-hidden="true" />}
        <h2 className={branded ? "font-display text-xl font-semibold" : "text-lg font-semibold"}>Obrigado, {row.client_name.split(" ")[0]}!</h2>
        <p className="mt-1 text-sm text-muted-foreground">Seus dados foram enviados para a organização.</p>
        <Button variant="outline" className={branded ? "mt-5" : "mt-4"} onClick={() => setDone(false)}>Ver ou corrigir meus dados</Button>
      </div>
    );
  }

  const field = (k: keyof Fields, label: string, extra: Partial<ComponentProps<"input">> = {}, wide = false) => (
    <label className={`flex flex-col text-xs text-muted-foreground ${branded ? "gap-1.5 font-medium" : "gap-1"} ${wide ? "col-span-2" : ""}`}>
      {label}
      <input className={branded ? input : legacyInput} value={f[k]} onChange={(e) => set(k, e.target.value)} {...extra} />
    </label>
  );

  return (
    <div className={branded ? "" : "mt-6"}>
      <section className={branded ? "client-panel rounded-xl p-5" : "rounded-lg border border-border bg-card p-4"} aria-labelledby="pedido-title">
        {branded ? (
          <div className="mb-4 flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-lg border border-gold/35 bg-gold/10 text-gold">
              <PackageCheck className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-gold">Seu pedido</p>
              <h2 id="pedido-title" className="mt-0.5 font-display text-xl font-semibold">{row.client_name}</h2>
            </div>
          </div>
        ) : (
          <>
            <h2 id="pedido-title" className="text-lg font-semibold">{row.client_name}</h2>
            <p className="mb-2 text-xs text-muted-foreground">{row.round_name} — seu pedido</p>
          </>
        )}
        {branded && <p className="mb-3 text-xs text-muted-foreground">{row.round_name}</p>}
        <ul className={branded ? "space-y-2 text-sm" : "space-y-1 text-sm"}>
          {row.items.map((i, n) => (
            <li key={n} className={`flex justify-between gap-4 border-t border-border ${branded ? "pt-2" : "pt-1"}`}>
              <span>{i.name}</span><span className="shrink-0 text-muted-foreground">{i.qty} un.</span>
            </li>
          ))}
        </ul>
        <p className={branded ? "mt-4 rounded-md bg-secondary/45 px-3 py-2 text-xs leading-5 text-muted-foreground" : "mt-2 text-xs text-muted-foreground"}>Algo errado no pedido? Fale com a organização — aqui você só informa seus dados.</p>
      </section>
      {row.submitted_at && <p className={branded ? "mt-4 rounded-md border border-border bg-secondary/45 px-3 py-2 text-sm text-muted-foreground" : "mt-4 rounded-md bg-muted px-3 py-2 text-sm"}>Já recebemos seus dados. Se enviar de novo, os novos substituem os anteriores.</p>}
      <section className={branded ? "client-panel mt-5 rounded-xl p-5" : "mt-4"} aria-labelledby="endereco-title">
        {branded && (
          <div className="mb-5 flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-lg border border-gold/35 bg-gold/10 text-gold">
              <MapPin className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-gold">Para a entrega</p>
              <h2 id="endereco-title" className="mt-0.5 font-display text-xl font-semibold">Seus dados</h2>
            </div>
          </div>
        )}
        <form className="grid grid-cols-2 gap-3" onSubmit={(e) => void submit(e)}>
          {field("nome", "Nome completo (quem vai receber o produto)", { required: true, autoComplete: "name", maxLength: 150, placeholder: "Nome e sobrenome" }, true)}
          {field("cpf", "CPF", { inputMode: "numeric", required: true, value: f.cpf, onChange: (e) => set("cpf", formatCpf(e.target.value)), placeholder: "000.000.000-00" }, true)}
          {field("cep", "CEP", { inputMode: "numeric", required: true, autoComplete: "postal-code", value: f.cep, placeholder: "00000-000",
            onChange: (e) => { const v = formatCep(e.target.value); set("cep", v); void lookupCep(v); } })}
          <div className="flex items-end pb-2 text-xs text-muted-foreground">{cepMsg}</div>
          {field("rua", "Rua / Logradouro", { required: true, autoComplete: "address-line1", maxLength: 200 }, true)}
          {field("numero", "Número", { required: true, maxLength: 20 })}
          {field("complemento", "Complemento (opcional)", { autoComplete: "address-line2", maxLength: 100 })}
          {field("bairro", "Bairro", { required: true, maxLength: 100 }, true)}
          {field("cidade", "Cidade", { required: true, autoComplete: "address-level2", maxLength: 100 })}
          {field("estado", "Estado (UF)", { required: true, autoComplete: "address-level1", maxLength: 30 })}
          {err && <p role="alert" className="col-span-2 text-sm text-destructive">{err}</p>}
          <Button className={branded ? "col-span-2 mt-2 h-11 font-semibold shadow-lg" : "col-span-2"} disabled={busy}>{busy ? "Enviando…" : "Enviar meus dados"}</Button>
        </form>
      </section>
    </div>
  );
}

type Extras = { catalog: { id: string; name: string; price: number | null }[]; requests: { product_id: string; qty: number }[] };
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function ExtrasForm({ token, branded }: { token: string; branded: boolean }) {
  const q = useQuery({
    queryKey: ["extras-by-token", token],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("extras_by_token", { _token: token });
      if (error) throw error;
      return (data ?? { catalog: [], requests: [] }) as unknown as Extras;
    },
  });
  const [qty, setQty] = useState<Record<string, number>>({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (q.data) setQty(Object.fromEntries(q.data.requests.map((r) => [r.product_id, r.qty])));
  }, [q.data]);
  if (!q.data || q.data.catalog.length === 0) return null;
  const total = q.data.catalog.reduce((s, p) => s + (p.price ?? 0) * (qty[p.id] ?? 0), 0);
  const change = (id: string, d: number) => { setMsg(""); setQty((s) => ({ ...s, [id]: Math.max(0, Math.min(50, (s[id] ?? 0) + d)) })); };
  const save = async () => {
    setBusy(true); setMsg("");
    const items = Object.entries(qty).filter(([, n]) => n > 0).map(([product_id, n]) => ({ product_id, qty: n }));
    const { error } = await supabase.rpc("submit_extras_by_token", { _token: token, _items: items });
    setBusy(false);
    setMsg(error ? "Não foi possível enviar. Tente de novo." : items.length ? "Pedido de extras enviado! A organização confirma depois do pagamento." : "Pedido de extras removido.");
  };
  return (
    <section className={branded ? "client-panel mt-5 rounded-xl p-5" : "mt-8 rounded-lg border border-border bg-card p-4"}>
      <h2 className={branded ? "font-display text-xl font-semibold" : "text-lg font-semibold"}>Produtos extras</h2>
      <p className={branded ? "mb-3 mt-2 text-xs leading-5 text-muted-foreground" : "mb-3 text-xs text-muted-foreground"}>Quer adicionar algum produto? Escolha a quantidade e envie. Os extras só entram no seu pedido depois que a organização confirmar o pagamento.</p>
      <ul className="space-y-2">
        {q.data.catalog.map((p) => (
          <li key={p.id} className={`flex items-center gap-2 border-t border-border text-sm ${branded ? "pt-3" : "pt-2"}`}>
            <span className="flex-1">{p.name}<span className="block text-xs text-muted-foreground">{p.price == null ? "valor a definir" : brl(p.price)}</span></span>
            <Button type="button" size="sm" variant="outline" aria-label={`Diminuir ${p.name}`} onClick={() => change(p.id, -1)}>−</Button>
            <span className="w-6 text-center">{qty[p.id] ?? 0}</span>
            <Button type="button" size="sm" variant="outline" aria-label={`Aumentar ${p.name}`} onClick={() => change(p.id, 1)}>+</Button>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-right text-sm">Total dos extras: <strong className={branded ? "text-gold" : ""}>{brl(total)}</strong></p>
      {msg && <p role="status" className="mt-2 text-sm">{msg}</p>}
      <Button className={branded ? "mt-4 h-11 w-full font-semibold" : "mt-3 w-full"} disabled={busy} onClick={() => void save()}>{busy ? "Enviando…" : "Enviar pedido de extras"}</Button>
    </section>
  );
}
