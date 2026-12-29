import { findMatchingProduct, findProductReviewCandidates, type ProductAliases } from "@/lib/product-match";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { parseWhatsappMessage, type WhatsappDraft } from "@/lib/whatsapp-import";
import { brl, type Product } from "@/lib/store";
import { orderCalendarDate, orderDateTimestamp } from "@/lib/order-date";

const fields: { key: keyof Omit<WhatsappDraft, "items" | "unrecognized">; label: string }[] = [
  { key: "name", label: "Nome" }, { key: "phone", label: "Celular" },
  { key: "email", label: "E-mail" }, { key: "cpf", label: "CPF" },
  { key: "street", label: "Endereço" }, { key: "number", label: "Número" },
  { key: "complement", label: "Complemento" }, { key: "neighborhood", label: "Bairro" },
  { key: "cep", label: "CEP" }, { key: "city", label: "Cidade" },
  { key: "state", label: "Estado" }, { key: "paymentMethod", label: "Forma de pagamento" },
];

export function WhatsappImport({ onSave, onSaveName, products = [], aliases = {} }: { onSave: (draft: WhatsappDraft, orderDate: string) => void; onSaveName: (name: string, orderDate: string) => void; products?: Product[]; aliases?: ProductAliases }) {
  const [message, setMessage] = useState("");
  const [orderDate, setOrderDate] = useState(() => orderCalendarDate(new Date().toISOString()) ?? "");
  const [draft, setDraft] = useState<WhatsappDraft | null>(null);
  const invalid = !orderDateTimestamp(orderDate) || !draft?.name.trim() || !draft.items.length || draft.items.some((item) => !item.name.trim() || !Number.isSafeInteger(item.quantity) || !item.quantity || item.quantity < 1 || item.quantity > 10000 || (!products.some((p) => p.id === item.productId && !p.archived) && !findMatchingProduct(item.name, products, aliases)));
  const addClient = () => {
    const text = message.trim();
    if (!text || !orderDateTimestamp(orderDate)) return;
    if (!/[\r\n:]/.test(text)) {
      onSaveName(text, orderDate);
      setMessage("");
      setDraft(null);
      return;
    }
    const parsed = parseWhatsappMessage(text);
    setDraft({ ...parsed, items: parsed.items.map((item) => ({ ...item, productId: findMatchingProduct(item.name, products, aliases)?.id })) });
  };
  return (
    <section className="mb-4 rounded-lg border border-border p-4">
      <div className="space-y-4">
        <label className="block max-w-48 space-y-1 text-sm">Data do pedido
          <Input type="date" required value={orderDate} onChange={(event) => setOrderDate(event.target.value)} />
        </label>
        <label className="block space-y-1 text-sm">Novo cliente: digite o nome ou cole a mensagem completa do WhatsApp
          <Textarea className="min-h-28" placeholder="Nome do cliente ou formulário preenchido" value={message} onChange={(event) => { setMessage(event.target.value); setDraft(null); }} />
        </label>
        <Button type="button" disabled={!message.trim() || !orderDateTimestamp(orderDate)} onClick={addClient}>Adicionar cliente</Button>
        {draft && <div className="space-y-4">
          <p className="text-sm">Confira e corrija as informações antes de cadastrar.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {fields.map(({ key, label }) => <label key={key} className="grid gap-1 text-sm">{label}
              <Input value={draft[key]} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
            </label>)}
          </div>
          <div className="space-y-2">
            <h3 className="font-medium">Produtos e quantidades</h3>
            {draft.items.map((item, index) => <div key={index} className="flex flex-wrap items-end gap-2">
              <label className="min-w-48 flex-1 text-sm">Como veio na mensagem<Input value={item.name} onChange={(event) => setDraft({ ...draft, items: draft.items.map((row, i) => i === index ? { ...row, name: event.target.value, productId: findMatchingProduct(event.target.value, products, aliases)?.id, learnAlias: false } : row) })} /></label>
              <label className="w-28 text-sm">Quantidade<Input type="number" min={1} max={10000} step={1} value={item.quantity ?? ""} onChange={(event) => setDraft({ ...draft, items: draft.items.map((row, i) => i === index ? { ...row, quantity: event.target.value === "" ? null : Number(event.target.value) } : row) })} /></label>
              {products.length > 0 && <label className="min-w-48 flex-1 text-sm">Produto da tabela
                <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={item.productId ?? ""} onChange={(event) => setDraft({ ...draft, items: draft.items.map((row, i) => i === index ? { ...row, productId: event.target.value || undefined, learnAlias: Boolean(event.target.value) } : row) })}>
                  <option value="">Selecione o produto da tabela</option>
                  {products.map((product) => <option key={product.id} value={product.id}>{product.name} — {product.price == null ? "sem preço" : brl(product.price)}</option>)}
                </select>
              </label>}
              {item.productId && <p className="w-full text-xs text-muted-foreground">Produto vinculado: {products.find((product) => product.id === item.productId)?.name}</p>}
              {!item.productId && <p className="w-full text-xs text-destructive">Não identificado automaticamente. Escolha um produto e confira a dosagem.</p>}
              {/\b(?:box|caixa)\s+com\s+10\b/i.test(item.name) && <p className="w-full text-xs text-destructive">A quantidade recebida pode ser de caixas. Confira e informe a quantidade de unidades.</p>}
              {!item.productId && findProductReviewCandidates(item.name, products).length > 0 && <div className="w-full text-xs">Sugestões para conferir (verifique a dosagem): {findProductReviewCandidates(item.name, products).map((product) => <button key={product.id} type="button" className="mr-2 underline" onClick={() => setDraft({ ...draft, items: draft.items.map((row, i) => i === index ? { ...row, productId: product.id, learnAlias: true } : row) })}>{product.name}</button>)}</div>}
              <Button type="button" variant="outline" onClick={() => setDraft({ ...draft, items: draft.items.filter((_, i) => i !== index) })}>Remover</Button>
            </div>)}
            <Button type="button" variant="outline" size="sm" onClick={() => setDraft({ ...draft, items: [...draft.items, { name: "", quantity: null, source: "" }] })}>Adicionar produto</Button>
            <p className="text-xs text-muted-foreground">Confira as correspondências e quantidades. Para nomes não reconhecidos ou sem dosagem, selecione o produto da tabela. O sistema memoriza nomes confirmados com dosagem; nenhum produto será criado automaticamente.</p>
          </div>
          {!!draft.unrecognized.length && <div className="rounded-md bg-muted p-3 text-sm"><p>Trechos não identificados — confira a mensagem:</p><ul className="list-inside list-disc">{draft.unrecognized.map((line, i) => <li key={i}>{line}</li>)}</ul></div>}
          <Button type="button" disabled={invalid} onClick={() => { onSave(draft, orderDate); setMessage(""); setDraft(null); }}>Cadastrar cliente e pedido</Button>
          {invalid && <p className="text-xs text-muted-foreground">Preencha o nome, as quantidades e selecione os produtos da tabela.</p>}
        </div>}
      </div>
    </section>
  );
}
