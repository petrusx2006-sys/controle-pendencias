import { removeUnusedImages } from "./product-images.server";
import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import { orderCalendarDate } from "./order-date";
import { catalog, localPhone, quote, validPhone, type Checkout } from "./shop";
import type { Client, Data } from "./store";

export async function snapshot() {
  const { data, error } = await supabaseAdmin
    .from("app_state")
    .select("data,updated_at")
    .eq("id", "main")
    .maybeSingle();
  if (error) throw new Error("Não foi possível carregar os pedidos.");
  return { state: data?.data as unknown as Data | undefined, version: data?.updated_at };
}

// Escrita condicional: uma aba aberta antes da compra não pode substituir a nova ficha.
async function commit(state: Data, version: string | undefined) {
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

export function preserveIncoming(local: Data, remote: Data, removed: string[]) {
  return {
    ...local,
    rounds: local.rounds.map((round) => {
      const current = remote.rounds.find((r) => r.id === round.id);
      if (!current) return round;
      const existing = new Set(round.clients.map((c) => c.id));
      const incoming = current.clients.filter(
        (c) => c.online && !existing.has(c.id) && !removed.includes(c.id),
      );
      return { ...round, clients: [...round.clients, ...incoming] };
    }),
  };
}

export async function savePanel(local: Data, removed: string[]) {
  for (let i = 0; i < 5; i++) {
    const { state, version } = await snapshot();
    const next = state ? preserveIncoming(local, state, removed) : local;
    if (await commit(next, version)) {
      // Somente depois de persistir o catálogo. A limpeza não deve repetir uma gravação concluída.
      if (state)
        await removeUnusedImages(state, next).catch(() =>
          console.warn("Limpeza de miniaturas pendente."),
        );
      return;
    }
  }
  throw new Error("A lista mudou. Tente salvar novamente.");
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
