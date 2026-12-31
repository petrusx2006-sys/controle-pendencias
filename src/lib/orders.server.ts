import { syncAllStockDeliveries, syncStockDelivery } from "./stock-delivery";
import { removeUnusedImages } from "./product-images.server";
import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import { orderCalendarDate } from "./order-date";
import { catalog, localPhone, quote, validPhone, type Checkout } from "./shop";
import {
  comparable,
  revision,
  withoutHistory,
  type ChangeSet,
  type HistoryUpdate,
  type OrderEvent,
} from "./order-history";
import { splitContacts, type Client, type Data } from "./store";

export async function snapshot() {
  const { data, error } = await supabaseAdmin
    .from("app_state")
    .select("data,updated_at")
    .eq("id", "main")
    .maybeSingle();
  if (error) throw new Error("Não foi possível carregar os pedidos.");
  const state = data?.data as unknown as Data | undefined;
  return { state: state ? syncAllStockDeliveries(state) : undefined, version: data?.updated_at };
}

// Escrita condicional: uma aba aberta antes da compra não pode substituir a nova ficha.
export async function commit(state: Data, version: string | undefined) {
  const updated_at = new Date(
    Math.max(Date.now(), version ? Date.parse(version) + 1 : 0),
  ).toISOString();
  const payload = { data: state as unknown as NonNullable<Json>, updated_at };
  const { data, error } = version
    ? await supabaseAdmin
        .from("app_state")
        .update(payload)
        .eq("id", "main")
        .eq("updated_at", version)
        .select("id")
    : await supabaseAdmin
        .from("app_state")
        .insert({ id: "main", ...payload })
        .select("id");
  if (error && error.code !== "23505") throw new Error("Erro ao salvar pedidos.");
  return Boolean(data?.length);
}

function record(
  client: Client,
  author: string,
  action: string,
  kind: OrderEvent["kind"],
): HistoryUpdate {
  const event = { id: crypto.randomUUID(), at: new Date().toISOString(), author, action, kind };
  return { id: client.id, history: [event, ...(client.history ?? [])] };
}

function description(previous: Client | undefined, client: Client) {
  if (!previous) return "Ficha criada";
  const labels = new Set<string>();
  const changes: Partial<Record<keyof Client, string>> = {
    name: "nome",
    telefone: "telefone",
    email: "e-mail",
    trackingCode: "rastreio",
    orderDate: "data do pedido",
    deliveryBusinessDays: "prazo",
    paymentStatus: "pagamento",
    paymentMethod: "forma de pagamento",
    items: "itens ou entrega",
    deliveredAt: "entrega",
    cancelled: client.cancelled ? "cancelamento" : "reativação",
    online: "leitura do pedido",
  };
  const fields = new Set([...Object.keys(previous), ...Object.keys(client)] as (keyof Client)[]);
  for (const key of fields) {
    if (key !== "history" && comparable(previous[key]) !== comparable(client[key]))
      labels.add(changes[key] ?? "pedido");
  }
  return [...labels].join(", ");
}

// O navegador identifica quais fichas editou. A autoria e o histórico vêm sempre do servidor.
export async function savePanel(
  input: Data,
  removed: string[],
  changes: ChangeSet,
  author: string,
) {
  const local = splitContacts(input).blob;
  const edits = new Map(changes.edits.map((edit) => [edit.id, edit.revision]));
  const deleted = new Set(removed);
  for (let i = 0; i < 5; i++) {
    const { state, version } = await snapshot();
    const remote = new Map(state?.rounds.flatMap((r) => r.clients.map((c) => [c.id, c] as const)));
    const updates: HistoryUpdate[] = [];
    const conflict = { conflict: true as const };
    for (const [id, base] of edits) {
      const previous = remote.get(id);
      if (revision(previous) !== base && !(deleted.has(id) && !previous)) return conflict;
    }
    const next = structuredClone(changes.settings || !state ? local : state);
    // O estoque é atualizado apenas pelo servidor, nunca pela cópia de uma aba.
    if (state?.inventory) next.inventory = structuredClone(state.inventory);
    else delete next.inventory;
    // A fila sobrevive à saída do navegador e a falhas na limpeza dos anexos.
    const pending = new Set(state?.pendingClientCleanup ?? []);
    for (const id of deleted)
      if (edits.has(id)) {
        pending.add(id);
        if (next.inventory) {
          delete next.inventory.releases[id];
          next.inventory.movements = next.inventory.movements.filter(
            (movement) => movement.clientId !== id,
          );
        }
      }
    next.pendingClientCleanup = [...pending];
    // Mesmo ao editar a tabela de produtos, começar com as fichas atuais do banco.
    for (const round of state?.rounds ?? []) {
      if (!next.rounds.some((r) => r.id === round.id)) next.rounds.push(round);
    }
    for (const round of next.rounds) {
      round.clients = (state?.rounds.find((r) => r.id === round.id)?.clients ?? []).filter(
        (c) => !(deleted.has(c.id) && edits.has(c.id)),
      );
    }
    const seen = new Set<string>();
    for (const round of local.rounds) {
      const target = next.rounds.find((r) => r.id === round.id);
      for (const raw of round.clients) {
        if (!edits.has(raw.id)) continue;
        if (!target || seen.has(raw.id) || deleted.has(raw.id)) return conflict;
        seen.add(raw.id);
        const previous = remote.get(raw.id);
        const index = target.clients.findIndex((c) => c.id === raw.id);
        if (previous && index < 0) return conflict;
        const client = withoutHistory(raw);
        // Itens já liberados não podem ser removidos ou reduzidos sem devolução.
        const releases = state?.inventory?.releases ?? {};
        for (const old of previous?.items ?? []) {
          const released = releases[previous!.id]?.[old.id] ?? 0;
          const current = client.items.find((item) => item.id === old.id);
          if (
            released &&
            (!current || current.productId !== old.productId || current.qty < released)
          )
            return conflict;
        }
        const reconciled = syncStockDelivery(client, state?.inventory);
        const action = description(previous, reconciled);
        if (!action) continue;
        const update = record(previous ?? client, author, action, "order");
        updates.push(update);
        target.clients[index < 0 ? target.clients.length : index] = { ...reconciled, ...update };
      }
    }
    if (await commit(next, version)) {
      if (state)
        await removeUnusedImages(state, next).catch(() =>
          console.warn("Limpeza de miniaturas pendente."),
        );
      return { conflict: false as const, updates };
    }
  }
  throw new Error("A lista mudou. Tente salvar novamente.");
}

// Remove a fila apenas quando os dados separados e anexos já foram apagados.
export async function finishClientCleanup(id: string) {
  for (let i = 0; i < 5; i++) {
    const { state, version } = await snapshot();
    if (!state) throw new Error("Não foi possível confirmar a exclusão.");
    if (state.rounds.some((r) => r.clients.some((c) => c.id === id)))
      throw new Error("A ficha voltou a existir.");
    if (!(state.pendingClientCleanup ?? []).includes(id)) return;
    state.pendingClientCleanup = state.pendingClientCleanup!.filter((clientId) => clientId !== id);
    if (await commit(state, version)) return;
  }
  throw new Error("Não foi possível finalizar a exclusão. Tente novamente.");
}

// Contatos e anexos são salvos separadamente. Registrar só a operação concluída.
export async function recordActivity(
  id: string,
  author: string,
  kind: "receipt" | "contact",
  action: string,
) {
  for (let i = 0; i < 5; i++) {
    const { state, version } = await snapshot();
    const client = state?.rounds.flatMap((r) => r.clients).find((c) => c.id === id);
    if (!client || !state) throw new Error("Ficha indisponível.");
    const update = record(client, author, action, kind);
    client.history = update.history;
    if (await commit(state, version)) return update;
  }
  throw new Error("Não foi possível registrar a alteração.");
}

export async function receiveOrder(input: Checkout) {
  const { telefone, email, ...contact } = input.delivery;
  const fingerprint = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const clientId = crypto.randomUUID();
  const code = crypto.randomUUID().slice(0, 8).toUpperCase();
  let inserted = false;
  let uncertain = false;
  try {
    for (let attempt = 0; attempt < 5; attempt++) {
      const { state, version } = await snapshot();
      const round = state?.rounds[0];
      if (!state || !round || !state.orderPhone || !validPhone(state.orderPhone))
        return { error: "Pedidos temporariamente indisponíveis." } as const;
      const phone = localPhone(state.orderPhone);
      const previous = round.clients.find((c) => c.online?.requestId === input.requestId);
      if (previous?.online) {
        if (previous.online.fingerprint !== fingerprint)
          return {
            error:
              "Pedido " +
              previous.online.code +
              " já registrado. Entre em contato com a equipe para corrigir os dados.",
          } as const;
        return { code: previous.online.code, phone } as const;
      }
      let order;
      try {
        order = quote(input.groups, catalog(round.products));
      } catch {
        return { error: "Confira os produtos e as quantidades de cada box." } as const;
      }
      if (order.expected !== input.expected)
        return {
          error: "A tabela mudou. Atualize a página e confira os preços antes de enviar.",
        } as const;
      const now = new Date().toISOString();
      const client: Client = {
        id: clientId,
        name: contact.nome_completo,
        telefone,
        email,
        createdAt: now,
        orderDate: orderCalendarDate(now)!,
        paymentStatus: "pending",
        online: { requestId: input.requestId, fingerprint, code, unread: true },
        items: order.lines.map(({ productId, qty, sale }) => ({
          id: crypto.randomUUID(),
          productId,
          qty,
          sale,
          delivered: false,
        })),
      };
      client.history = record(client, "Cliente", "Pedido enviado pelo link", "order").history;
      if (!inserted) {
        const { error } = await supabaseAdmin
          .from("client_contacts")
          .insert({ ...contact, client_id: clientId, submitted_at: now, updated_at: now });
        if (error) throw new Error("Erro ao salvar dados de entrega.");
        inserted = true;
      }
      uncertain = true;
      const saved = await commit(
        {
          ...state,
          rounds: [{ ...round, clients: [...round.clients, client] }, ...state.rounds.slice(1)],
        },
        version,
      );
      uncertain = false;
      if (saved) {
        inserted = false;
        return { code, phone } as const;
      }
    }
    return { error: "A loja está ocupada. Tente novamente." } as const;
  } finally {
    // Em caso de perda de conexão, jamais apagar o contato de um pedido possivelmente confirmado.
    if (inserted && !uncertain)
      await supabaseAdmin.from("client_contacts").delete().eq("client_id", clientId);
  }
}
