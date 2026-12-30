import {
  findMatchingProduct,
  findProductReviewCandidates,
  type ProductAliases,
} from "@/lib/product-match";
import { useMemo, useState } from "react";
import { TriangleAlert, UserRoundCheck } from "lucide-react";
import { findPreviousOrders, type PreviousOrder } from "@/lib/duplicate-orders";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { parseWhatsappMessage, type WhatsappDraft } from "@/lib/whatsapp-import";
import { brl, type Round, type Product } from "@/lib/store";
import { orderCalendarDate, orderDateTimestamp } from "@/lib/order-date";

const fields: { key: keyof Omit<WhatsappDraft, "items" | "unrecognized">; label: string }[] = [
  { key: "name", label: "Nome" },
  { key: "phone", label: "Celular" },
  { key: "email", label: "E-mail" },
  { key: "cpf", label: "CPF" },
  { key: "street", label: "Endereço" },
  { key: "number", label: "Número" },
  { key: "complement", label: "Complemento" },
  { key: "neighborhood", label: "Bairro" },
  { key: "cep", label: "CEP" },
  { key: "city", label: "Cidade" },
  { key: "state", label: "Estado" },
  { key: "paymentMethod", label: "Forma de pagamento" },
];

function PreviousOrders({
  matches,
  onDiscard,
}: {
  matches: PreviousOrder[];
  onDiscard: () => void;
}) {
  const first = matches[0];
  if (!first) return null;
  const possible = first.sameItems || first.reason === "nome";
  const Icon = possible ? TriangleAlert : UserRoundCheck;
  const dateLabel = (date: string | null) =>
    date ? date.split("-").reverse().join("/") : "Sem data";
  return (
    <aside
      className={
        "rounded-xl border p-3 text-sm " +
        (possible
          ? "border-amber-300 bg-amber-50 text-amber-950"
          : "border-teal-200 bg-teal-50 text-teal-950")
      }
    >
      <div role="alert">
        <p className="flex items-center gap-2 font-semibold">
          <Icon size={18} className="shrink-0" />
          {first.sameItems
            ? "Possível ficha repetida"
            : first.reason === "nome"
              ? "Já existe uma ficha com esse nome"
              : "Cliente já cadastrado"}
        </p>
        <p className="mt-1">
          {first.sameItems
            ? "Encontramos uma ficha com o mesmo " +
              first.reason +
              ", os mesmos produtos e as mesmas quantidades."
            : first.reason === "nome"
              ? "Confira se é a mesma pessoa antes de continuar."
              : "Encontramos uma ficha com o mesmo " +
                first.reason +
                ". Confira se é um novo pedido."}
        </p>
        <p className="mt-2 break-words font-medium">
          {first.name} · {dateLabel(first.date)} · {first.status}
        </p>
      </div>
      <details className="mt-2">
        <summary className="cursor-pointer font-medium underline underline-offset-2">
          {matches.length === 1
            ? "Conferir pedido anterior"
            : "Conferir " + matches.length + " fichas anteriores"}
        </summary>
        <ul className="mt-2 max-h-44 space-y-2 overflow-y-auto">
          {matches.map((m) => (
            <li key={m.id} className="break-words rounded-lg bg-white/70 p-2">
              <p className="font-medium">
                {m.name} · {dateLabel(m.date)} · {m.status}
              </p>
              <p>{m.summary || "Sem produtos cadastrados"}</p>
              {m.sameItems && <p className="font-semibold">Produtos e quantidades iguais</p>}
            </li>
          ))}
        </ul>
      </details>
      <button
        type="button"
        className="mt-2 cursor-pointer font-medium underline underline-offset-2"
        onClick={onDiscard}
      >
        Descartar nova ficha
      </button>
    </aside>
  );
}

export function WhatsappImport({
  onSave,
  onSaveName,
  products = [],
  aliases = {},
  rounds = [],
}: {
  onSave: (draft: WhatsappDraft, orderDate: string) => void;
  onSaveName: (name: string, orderDate: string) => void;
  products?: Product[];
  aliases?: ProductAliases;
  rounds?: Round[];
}) {
  const [message, setMessage] = useState("");
  const [orderDate, setOrderDate] = useState(
    () => orderCalendarDate(new Date().toISOString()) ?? "",
  );
  const [draft, updateDraft] = useState<WhatsappDraft | null>(null);
  const [confirmed, setConfirmed] = useState("");
  const setDraft = (next: WhatsappDraft | null) => {
    setConfirmed("");
    updateDraft(next);
  };
  const clear = () => {
    setMessage("");
    setDraft(null);
  };
  const text = message.trim();
  const parsed = useMemo(() => {
    if (!/[\r\n:]/.test(text)) return null;
    const result = parseWhatsappMessage(text);
    return {
      ...result,
      items: result.items.map((item) => ({
        ...item,
        productId: findMatchingProduct(item.name, products, aliases)?.id,
      })),
    };
  }, [text, products, aliases]);
  const matches = useMemo(
    () => (text ? findPreviousOrders(draft ?? parsed ?? { name: text }, rounds) : []),
    [draft, parsed, rounds, text],
  );
  const match = matches[0];
  const needsConfirmation = match && (match.sameItems || !parsed);
  const blocked = needsConfirmation && confirmed !== match.id;
  const confirmation = needsConfirmation && (
    <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm font-medium text-amber-950">
      <input
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 accent-teal-800"
        checked={confirmed === match.id}
        onChange={(e) => setConfirmed(e.target.checked ? match.id : "")}
      />
      <span>
        Conferi a ficha anterior e quero cadastrar outra
        {match.sameItems ? " com os mesmos produtos e quantidades" : " com esse nome"}.
      </span>
    </label>
  );
  const invalid =
    !orderDateTimestamp(orderDate) ||
    !draft?.name.trim() ||
    !draft.items.length ||
    draft.items.some(
      (item) =>
        !item.name.trim() ||
        !Number.isSafeInteger(item.quantity) ||
        !item.quantity ||
        item.quantity < 1 ||
        item.quantity > 10000 ||
        !products.some((p) => p.id === item.productId && !p.archived),
    );
  const addClient = () => {
    if (!text || !orderDateTimestamp(orderDate)) return;
    if (parsed) {
      setDraft(parsed);
      return;
    }
    if (blocked) return;
    onSaveName(text, orderDate);
    clear();
  };
  return (
    <section className="mb-4 rounded-lg border border-border p-4">
      <div className="space-y-4">
        <label className="block max-w-48 space-y-1 text-sm">
          Data do pedido
          <Input
            type="date"
            required
            value={orderDate}
            onChange={(event) => {
              setConfirmed("");
              setOrderDate(event.target.value);
            }}
          />
        </label>
        <label className="block space-y-1 text-sm">
          Novo cliente: digite o nome ou cole a mensagem completa do WhatsApp
          <Textarea
            className="min-h-28"
            placeholder="Nome do cliente ou formulário preenchido"
            value={message}
            onChange={(event) => {
              setMessage(event.target.value);
              setDraft(null);
            }}
          />
        </label>
        <PreviousOrders matches={matches} onDiscard={clear} />
        {!parsed && confirmation}
        {!draft && (
          <Button
            type="button"
            disabled={!text || !orderDateTimestamp(orderDate) || (!parsed && blocked)}
            onClick={addClient}
          >
            Adicionar cliente
          </Button>
        )}
        {draft && (
          <div className="space-y-4">
            <p className="text-sm">Confira e corrija as informações antes de cadastrar.</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {fields.map(({ key, label }) => (
                <label key={key} className="grid gap-1 text-sm">
                  {label}
                  <Input
                    value={draft[key]}
                    onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
                  />
                </label>
              ))}
            </div>
            <div className="space-y-2">
              <h3 className="font-medium">Produtos e quantidades</h3>
              {draft.items.map((item, index) => (
                <div key={index} className="flex flex-wrap items-end gap-2">
                  <label className="min-w-48 flex-1 text-sm">
                    Como veio na mensagem
                    <Input
                      value={item.name}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          items: draft.items.map((row, i) =>
                            i === index
                              ? {
                                  ...row,
                                  name: event.target.value,
                                  productId: findMatchingProduct(
                                    event.target.value,
                                    products,
                                    aliases,
                                  )?.id,
                                  learnAlias: false,
                                }
                              : row,
                          ),
                        })
                      }
                    />
                  </label>
                  <label className="w-28 text-sm">
                    Quantidade
                    <Input
                      type="number"
                      min={1}
                      max={10000}
                      step={1}
                      value={item.quantity ?? ""}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          items: draft.items.map((row, i) =>
                            i === index
                              ? {
                                  ...row,
                                  quantity:
                                    event.target.value === "" ? null : Number(event.target.value),
                                }
                              : row,
                          ),
                        })
                      }
                    />
                  </label>
                  {products.length > 0 && (
                    <label className="min-w-48 flex-1 text-sm">
                      Produto da tabela
                      <select
                        className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                        value={item.productId ?? ""}
                        onChange={(event) =>
                          setDraft({
                            ...draft,
                            items: draft.items.map((row, i) =>
                              i === index
                                ? {
                                    ...row,
                                    productId: event.target.value || undefined,
                                    learnAlias: Boolean(event.target.value),
                                  }
                                : row,
                            ),
                          })
                        }
                      >
                        <option value="">Selecione o produto da tabela</option>
                        {products.map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.name} —{" "}
                            {product.price == null ? "sem preço" : brl(product.price)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {item.productId && (
                    <p className="w-full text-xs text-muted-foreground">
                      Produto vinculado:{" "}
                      {products.find((product) => product.id === item.productId)?.name}
                    </p>
                  )}
                  {!item.productId && (
                    <p className="w-full text-xs text-destructive">
                      Não identificado automaticamente. Escolha um produto e confira a dosagem.
                    </p>
                  )}
                  {/\b(?:box|caixa)\s+com\s+10\b/i.test(item.name) && (
                    <p className="w-full text-xs text-destructive">
                      A quantidade recebida pode ser de caixas. Confira e informe a quantidade de
                      unidades.
                    </p>
                  )}
                  {!item.productId &&
                    findProductReviewCandidates(item.name, products).length > 0 && (
                      <div className="w-full text-xs">
                        Sugestões para conferir (verifique a dosagem):{" "}
                        {findProductReviewCandidates(item.name, products).map((product) => (
                          <button
                            key={product.id}
                            type="button"
                            className="mr-2 underline"
                            onClick={() =>
                              setDraft({
                                ...draft,
                                items: draft.items.map((row, i) =>
                                  i === index
                                    ? { ...row, productId: product.id, learnAlias: true }
                                    : row,
                                ),
                              })
                            }
                          >
                            {product.name}
                          </button>
                        ))}
                      </div>
                    )}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      setDraft({ ...draft, items: draft.items.filter((_, i) => i !== index) })
                    }
                  >
                    Remover
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setDraft({
                    ...draft,
                    items: [...draft.items, { name: "", quantity: null, source: "" }],
                  })
                }
              >
                Adicionar produto
              </Button>
              <p className="text-xs text-muted-foreground">
                Confira as correspondências e quantidades. Para nomes não reconhecidos ou sem
                dosagem, selecione o produto da tabela. O sistema memoriza nomes confirmados com
                dosagem; nenhum produto será criado automaticamente.
              </p>
            </div>
            {!!draft.unrecognized.length && (
              <div className="rounded-md bg-muted p-3 text-sm">
                <p>Trechos não identificados — confira a mensagem:</p>
                <ul className="list-inside list-disc">
                  {draft.unrecognized.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>
            )}
            {confirmation}
            <Button
              type="button"
              disabled={invalid || blocked}
              onClick={() => {
                if (invalid || blocked) return;
                onSave(draft, orderDate);
                clear();
              }}
            >
              Cadastrar cliente e pedido
            </Button>
            {invalid && (
              <p className="text-xs text-muted-foreground">
                Preencha o nome, as quantidades e selecione os produtos da tabela.
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
