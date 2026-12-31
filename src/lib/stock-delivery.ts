import type { Client, Data, Inventory } from "./store";

// As liberações existentes também definem a marcação das fichas antigas.
export function syncStockDelivery(client: Client, inventory: Inventory | undefined) {
  const releases = inventory?.releases[client.id];
  if (!releases) return client;
  const items = client.items.map((item) =>
    Object.hasOwn(releases, item.id)
      ? { ...item, delivered: (releases[item.id] ?? 0) >= item.qty }
      : item,
  );
  const complete = items.length > 0 && items.every((item) => item.delivered);
  const last = inventory?.movements.find(
    (movement) => movement.clientId === client.id && movement.kind === "release",
  )?.at;
  return { ...client, items, deliveredAt: complete ? (client.deliveredAt ?? last) : undefined };
}
export function syncAllStockDeliveries(data: Data): Data {
  if (!data.inventory) return data;
  return {
    ...data,
    rounds: data.rounds.map((round) => ({
      ...round,
      clients: round.clients.map((client) => syncStockDelivery(client, data.inventory)),
    })),
  };
}
