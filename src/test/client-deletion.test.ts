import { describe, expect, it, vi } from "vitest";
import { cleanupDeletedClient } from "@/lib/client-deletion";
import { newClient, type Data } from "@/lib/store";
import { validateClientDeletion } from "@/lib/organizer.functions";

const state: Data = { rounds: [{ id: "r", name: "Pedidos", products: [], clients: [{ ...newClient("Cliente"), id: "client-1" }] }] };
const repository = (data: Data | null) => ({
  readState: vi.fn().mockResolvedValue(data),
  removeLinks: vi.fn().mockResolvedValue(undefined),
  removeRequests: vi.fn().mockResolvedValue(undefined),
  removeReceipts: vi.fn().mockResolvedValue(undefined),
  removeContact: vi.fn().mockResolvedValue(undefined),
});

describe("exclusão da ficha", () => {
  it("remove links, solicitações e contato somente depois de salvar a exclusão", async () => {
    const repo = repository({ rounds: [{ ...state.rounds[0]!, clients: [] }] });
    await cleanupDeletedClient("client-1", repo);
    expect(repo.removeLinks).toHaveBeenCalledWith("client-1");
    expect(repo.removeRequests).toHaveBeenCalledWith("client-1");
    expect(repo.removeContact).toHaveBeenCalledWith("client-1");
    expect(repo.removeReceipts).toHaveBeenCalledWith("client-1");
  });

  it("não apaga contatos se a ficha ainda existir ou se o estado estiver ausente", async () => {
    for (const data of [state, null]) {
      const repo = repository(data);
      await expect(cleanupDeletedClient("client-1", repo)).rejects.toThrow();
      expect(repo.removeLinks).not.toHaveBeenCalled();
      expect(repo.removeRequests).not.toHaveBeenCalled();
      expect(repo.removeContact).not.toHaveBeenCalled();
      expect(repo.removeReceipts).not.toHaveBeenCalled();
    }
  });

  it("recusa identificadores inválidos", () => {
    expect(() => validateClientDeletion({ clientId: " " })).toThrow();
    expect(validateClientDeletion({ clientId: "client-1" })).toEqual({ clientId: "client-1" });
  });
});
