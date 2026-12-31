import { syncStockDelivery } from "./stock-delivery";
import { createHash } from "node:crypto";
import { snapshot, commit } from "./orders.server";
import type { Inventory, InventoryMovement } from "./store";
import type { InventoryAction } from "./inventory";

export class InventoryProblem extends Error {}

export async function changeInventory(action: InventoryAction, author: string) {
  const fingerprint = createHash("sha256").update(JSON.stringify(action)).digest("hex");
  const key = action.requestId + ":" + fingerprint;
  for (let attempt = 0; attempt < 6; attempt++) {
    const { state, version } = await snapshot();
    if (!state) throw new InventoryProblem("Cadastre um produto antes de usar o estoque.");
    const inv: Inventory = state.inventory ?? {
      balances: {},
      releases: {},
      movements: [],
      operations: [],
    };
    if (inv.operations.includes(key)) return { ok: true };
    if (inv.operations.some((op) => op.startsWith(action.requestId + ":")))
      throw new InventoryProblem("Operação inválida. Atualize a página.");
    const now = new Date().toISOString();
    const changes: InventoryMovement[] = [];
    const product = (id: string) =>
      state.rounds.flatMap((r) => r.products).find((p) => p.id === id);
    const append = (
      productId: string,
      name: string,
      delta: number,
      extra: Partial<InventoryMovement> = {},
    ) => {
      const balance = (inv.balances[productId] ?? 0) + delta;
      if (balance < 0)
        throw new InventoryProblem(
          "Estoque insuficiente para " +
            name +
            ". Disponível: " +
            (inv.balances[productId] ?? 0) +
            ".",
        );
      if (!Number.isSafeInteger(balance) || balance > 100000000)
        throw new InventoryProblem("Quantidade de estoque inválida.");
      inv.balances[productId] = balance;
      changes.push({
        id: crypto.randomUUID(),
        at: now,
        author,
        productId,
        productName: name,
        delta,
        kind: action.kind,
        ...extra,
      });
    };
    if (action.kind === "adjustment") {
      const p = product(action.productId);
      if (!p || p.archived) throw new InventoryProblem("Produto indisponível na tabela.");
      append(p.id, p.name, action.delta, action.reason ? { reason: action.reason } : {});
    } else {
      const round = state.rounds.find((r) => r.clients.some((c) => c.id === action.clientId));
      const client = round?.clients.find((c) => c.id === action.clientId);
      if (!client || !round) throw new InventoryProblem("Ficha indisponível.");
      if (client.cancelled && action.kind === "release")
        throw new InventoryProblem("Não é possível liberar um pedido cancelado.");
      const wasComplete = client.items.length > 0 && client.items.every((item) => item.delivered);
      const released = inv.releases[client.id] ?? {};
      const lines =
        action.kind === "return" ? [{ itemId: action.itemId, qty: action.qty }] : action.lines;
      if (new Set(lines.map((l) => l.itemId)).size !== lines.length)
        throw new InventoryProblem("Item repetido na operação.");
      for (const line of lines) {
        const item = client.items.find((i) => i.id === line.itemId);
        if (!item) throw new InventoryProblem("O item mudou. Atualize a ficha.");
        const p = round.products.find((p) => p.id === item.productId);
        if (!p)
          throw new InventoryProblem("Produto não encontrado. Corrija a ficha antes de continuar.");
        const prior = released[item.id] ?? 0;
        if (action.kind === "release" && line.qty > item.qty - prior)
          throw new InventoryProblem(
            "A quantidade de " + p.name + " ultrapassa o restante do pedido.",
          );
        if (action.kind === "return" && line.qty > prior)
          throw new InventoryProblem(
            "A devolução ultrapassa a quantidade liberada de " + p.name + ".",
          );
        const delta = action.kind === "return" ? line.qty : -line.qty;
        append(p.id, p.name, delta, {
          clientId: client.id,
          clientName: client.name,
          itemId: item.id,
          ...(action.kind === "return" ? { reason: action.reason } : {}),
        });
        released[item.id] = prior - delta;
      }
      inv.releases[client.id] = released;
      const synchronized = syncStockDelivery(client, inv);
      client.items = synchronized.items;
      client.deliveredAt = synchronized.deliveredAt;
      if (client.items.length && client.items.every((item) => item.delivered) && !wasComplete)
        client.deliveredAt = now;
      client.history = [
        {
          id: crypto.randomUUID(),
          at: now,
          author,
          kind: "order",
          action:
            (action.kind === "return" ? "Devolução ao estoque: " : "Liberação do estoque: ") +
            changes.map((m) => Math.abs(m.delta) + " × " + m.productName).join(", "),
        },
        ...(client.history ?? []),
      ];
    }
    inv.movements.unshift(...changes);
    inv.operations.push(key);
    state.inventory = inv;
    if (await commit(state, version)) return { ok: true };
  }
  throw new InventoryProblem("O estoque mudou. Tente novamente.");
}
