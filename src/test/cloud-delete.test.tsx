import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getOrganizerState: vi.fn(), getOrganizerContacts: vi.fn(),
  saveOrganizerState: vi.fn(), saveOrganizerContacts: vi.fn(), deleteOrganizerClientData: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/organizer.functions", () => api);

import { useCloudData } from "@/lib/cloud-store";
import { newClient } from "@/lib/store";

describe("exclusão sincronizada", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getOrganizerState.mockResolvedValue({ rounds: [{ id: "r1", name: "Pedidos", products: [], clients: [{ ...newClient("Pessoa"), id: "c1" }] }] });
    api.getOrganizerContacts.mockResolvedValue([]);
    api.saveOrganizerState.mockResolvedValue({ ok: true });
    api.saveOrganizerContacts.mockResolvedValue({ ok: true });
    api.deleteOrganizerClientData.mockResolvedValue({ ok: true });
  });

  it("salva a remoção antes de limpar dados relacionados", async () => {
    const { result } = renderHook(() => useCloudData());
    await waitFor(() => expect(result.current.data).not.toBeNull());
    act(() => result.current.deleteClient("r1", "c1"));
    await waitFor(() => expect(api.deleteOrganizerClientData).toHaveBeenCalledWith({ data: { clientId: "c1" } }), { timeout: 3000 });
    expect(api.saveOrganizerState).toHaveBeenCalledWith(expect.objectContaining({ data: { data: expect.objectContaining({ rounds: [expect.objectContaining({ clients: [] })] }) } }));
    expect(api.saveOrganizerState.mock.invocationCallOrder[0]).toBeLessThan(api.deleteOrganizerClientData.mock.invocationCallOrder[0]!);
    await waitFor(() => expect(result.current.status).toBe("saved"));
  });

  it("mantém o erro e permite repetir a limpeza se ela falhar", async () => {
    api.deleteOrganizerClientData.mockRejectedValueOnce(new Error("falha"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { result } = renderHook(() => useCloudData());
    await waitFor(() => expect(result.current.data).not.toBeNull());
    act(() => result.current.deleteClient("r1", "c1"));
    await waitFor(() => expect(result.current.status).toBe("error"), { timeout: 3000 });
    await act(async () => result.current.retry());
    expect(api.deleteOrganizerClientData).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe("saved");
    log.mockRestore();
  });
});
