import type { Data } from "./store";

type CleanupRepository = {
  readState: () => Promise<Data | null>;
  removeLinks: (id: string) => Promise<void>;
  removeRequests: (id: string) => Promise<void>;
  removeReceipts: (id: string) => Promise<void>;
  removeContact: (id: string) => Promise<void>;
};

/** Só apaga os dados separados depois que a ficha deixou de existir no estado salvo. */
export async function cleanupDeletedClient(id: string, repository: CleanupRepository) {
  const state = await repository.readState();
  if (!state || !Array.isArray(state.rounds)) throw new Error("Não foi possível confirmar a exclusão da ficha.");
  if (state.rounds.some((round) => round.clients.some((client) => client.id === id))) {
    throw new Error("A ficha ainda existe. Salve a exclusão antes de remover os dados de contato.");
  }
  await repository.removeLinks(id);
  await repository.removeRequests(id);
  await repository.removeContact(id);
  await repository.removeReceipts(id);
}
