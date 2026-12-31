import type { Client, Data } from "./store";

export type OrderEvent = {
  id: string;
  at: string;
  author: string;
  action: string;
  kind: "order" | "contact" | "receipt";
};
export type ChangeSet = {
  edits: { id: string; revision: string | null }[];
  settings: boolean;
};
export type HistoryUpdate = { id: string; history: OrderEvent[] };

export function revision(client: Client | undefined) {
  if (!client) return null;
  return client.history?.find((event) => event.kind === "order")?.id ?? "";
}

// jsonb pode devolver as chaves em outra ordem depois do salvamento.
export function comparable(value: unknown) {
  return JSON.stringify(value, (_, entry) =>
    entry && typeof entry === "object" && !Array.isArray(entry)
      ? Object.fromEntries(
          Object.keys(entry)
            .sort()
            .map((key) => [key, entry[key]]),
        )
      : entry,
  );
}
export function withoutHistory(client: Client) {
  const { history: _history, ...fields } = client;
  return fields;
}
function settings(data: Data) {
  const { inventory: _inventory, pendingClientCleanup: _pendingClientCleanup, ...rest } = data;
  return { ...rest, rounds: data.rounds.map(({ clients: _clients, ...rest }) => rest) };
}

export function changeSet(before: Data | null, next: Data, removed: string[]): ChangeSet {
  const previous = new Map(before?.rounds.flatMap((r) => r.clients.map((c) => [c.id, c] as const)));
  const edits = removed.map((id) => ({ id, revision: revision(previous.get(id)) }));
  for (const round of next.rounds) {
    for (const client of round.clients) {
      const base = previous.get(client.id);
      if (!base || comparable(withoutHistory(client)) !== comparable(withoutHistory(base)))
        edits.push({ id: client.id, revision: revision(base) });
    }
  }
  return {
    edits,
    settings: !before || comparable(settings(before)) !== comparable(settings(next)),
  };
}

export function applyHistory(data: Data, updates: HistoryUpdate[]): Data {
  const histories = new Map(updates.map((row) => [row.id, row.history]));
  return {
    ...data,
    rounds: data.rounds.map((round) => ({
      ...round,
      clients: round.clients.map((client) => {
        const history = histories.get(client.id);
        return history ? { ...client, history } : client;
      }),
    })),
  };
}
