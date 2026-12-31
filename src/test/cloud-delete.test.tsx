import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getOrganizerState: vi.fn(),
  getOrganizerContacts: vi.fn(),
  saveOrganizerState: vi.fn(),
  saveOrganizerContacts: vi.fn(),
  deleteOrganizerClientData: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/organizer.functions", () => api);

import { useCloudData } from "@/lib/cloud-store";
import { newClient } from "@/lib/store";

describe("exclusão sincronizada", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getOrganizerState.mockResolvedValue({
      rounds: [
        {
          id: "r1",
          name: "Pedidos",
          products: [],
          clients: [{ ...newClient("Pessoa"), id: "c1" }],
        },
      ],
    });
    api.getOrganizerContacts.mockResolvedValue([]);
    api.saveOrganizerState.mockResolvedValue({ conflict: false, updates: [] });
    api.saveOrganizerContacts.mockResolvedValue({ ok: true });
    api.deleteOrganizerClientData.mockResolvedValue({ ok: true });
  });

  it("salva a remoção antes de limpar dados relacionados", async () => {
    const { result } = renderHook(() => useCloudData({ username: "ana" }));
    await waitFor(() => expect(result.current.data).not.toBeNull());
    act(() => result.current.deleteClient("r1", "c1"));
    await waitFor(
      () =>
        expect(api.deleteOrganizerClientData).toHaveBeenCalledWith({ data: { clientId: "c1" } }),
      { timeout: 3000 },
    );
    expect(api.saveOrganizerState).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          removed: ["c1"],
          username: "ana",
          changes: { edits: [{ id: "c1", revision: "" }], settings: false },
          data: expect.objectContaining({ rounds: [expect.objectContaining({ clients: [] })] }),
        },
      }),
    );
    expect(api.saveOrganizerState.mock.invocationCallOrder[0]).toBeLessThan(
      api.deleteOrganizerClientData.mock.invocationCallOrder[0]!,
    );
    await waitFor(() => expect(result.current.status).toBe("saved"));
  });

  it("mantém o erro e permite repetir a limpeza se ela falhar", async () => {
    api.deleteOrganizerClientData.mockRejectedValueOnce(new Error("falha"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { result } = renderHook(() => useCloudData({ username: "ana" }));
    await waitFor(() => expect(result.current.data).not.toBeNull());
    act(() => result.current.deleteClient("r1", "c1"));
    await waitFor(() => expect(result.current.status).toBe("error"), { timeout: 3000 });
    await act(async () => result.current.retry());
    expect(api.deleteOrganizerClientData).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe("saved");
    log.mockRestore();
  });
});

it("atualiza as fichas ao voltar para o painel sem sobrescrever uma edição local", async () => {
  const first = { rounds: [{ id: "r1", name: "Pedidos", products: [], clients: [] }] };
  const incoming = { rounds: [{ ...first.rounds[0]!, clients: [newClient("Novo pedido")] }] };
  api.getOrganizerState.mockResolvedValueOnce(first).mockResolvedValueOnce(incoming);
  api.getOrganizerContacts.mockResolvedValue([]);
  const { result } = renderHook(() => useCloudData({ username: "ana" }));
  await waitFor(() => expect(result.current.status).toBe("saved"));
  act(() => window.dispatchEvent(new Event("focus")));
  await waitFor(() => expect(result.current.data).toEqual(incoming));
  const editing = { ...incoming, orderPhone: "11999992222" };
  act(() => result.current.setData(editing));
  await act(async () => {
    window.dispatchEvent(new Event("focus"));
  });
  expect(result.current.data).toEqual(editing);
});

it("mostra a autoria confirmada de alteração apenas no endereço e não envia o histórico de volta", async () => {
  const client = { ...newClient("Pessoa"), id: "ab" };
  const event = {
    id: "2",
    at: "2026-12-30T23:45:00Z",
    author: "Ana",
    kind: "contact",
    action: "Dados cadastrais ou endereço",
  };
  const round = { id: "r1", name: "Pedidos", products: [], clients: [client] };
  api.getOrganizerState.mockResolvedValueOnce({ rounds: [round] });
  api.getOrganizerContacts.mockResolvedValueOnce([]);
  api.saveOrganizerContacts.mockResolvedValueOnce({
    conflict: false,
    update: { id: "ab", history: [event] },
    version: "v2",
  });
  const { result } = renderHook(() => useCloudData({ username: "ana" }));
  await waitFor(() => expect(result.current.status).toBe("saved"));
  act(() =>
    result.current.setData({ rounds: [{ ...round, clients: [{ ...client, rua: "Rua Teste" }] }] }),
  );
  await act(async () => result.current.retry());
  const saved = result.current.data!.rounds[0]!.clients[0]!;
  expect(saved.history).toEqual([event]);
  api.saveOrganizerState.mockResolvedValueOnce({ conflict: false, updates: [] });
  act(() =>
    result.current.setData({ rounds: [{ ...round, clients: [{ ...saved, name: "Atualizado" }] }] }),
  );
  await act(async () => result.current.retry());
  const payload = api.saveOrganizerState.mock.calls.at(-1)![0].data.data;
  expect(payload.rounds[0].clients[0]).not.toHaveProperty("history");
  expect(JSON.stringify(payload)).not.toContain("Rua Teste");
});

it("retoma a limpeza pendente ao reabrir o painel depois de falha ou fechamento", async () => {
  api.getOrganizerState.mockResolvedValueOnce({
    rounds: [{ id: "r1", name: "Pedidos", products: [], clients: [] }],
    pendingClientCleanup: ["apagado"],
  });
  api.getOrganizerContacts.mockResolvedValueOnce([]);
  api.saveOrganizerState.mockResolvedValue({ conflict: false, updates: [] });
  api.deleteOrganizerClientData.mockResolvedValue({ ok: true });
  const { result } = renderHook(() => useCloudData({ username: "ana" }));
  await waitFor(() =>
    expect(api.deleteOrganizerClientData).toHaveBeenCalledWith({ data: { clientId: "apagado" } }),
  );
  await waitFor(() => expect(result.current.status).toBe("saved"));
});
