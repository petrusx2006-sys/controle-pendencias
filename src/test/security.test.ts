import { beforeEach, expect, it, vi } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/password";
import {
  activeOrganizer,
  requireOrganizer,
  issueClientLink,
  revokeClientLink,
  signIn,
  updatePassword,
} from "@/lib/organizer.server";
import { allowAttempt } from "@/lib/limits.server";
import { passwordChangeSchema } from "@/lib/account";

const mocks = vi.hoisted(() => ({ session: vi.fn(), from: vi.fn(), rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: mocks }));
vi.mock("@tanstack/react-start/server", () => ({
  setResponseHeader: vi.fn(),
  useSession: mocks.session,
  getRequestHeader: () => "192.0.2.10",
  getRequestIP: vi.fn(),
}));

const change = {
  current: "previous-sample",
  next: "new-password-sample",
  confirmation: "new-password-sample",
};
let hash: string;
let session: { data: { version?: string } };
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("SESSION_SECRET", "simulated-secret-used-for-tests-only");
  hash = hashPassword(change.current);
  session = { data: {} };
  mocks.session.mockImplementation(async () => ({
    data: session.data,
    update: async (data: { version: string }) => {
      session.data = data;
    },
  }));
  mocks.rpc.mockResolvedValue({ data: true, error: null });
  mocks.from.mockImplementation((table: string) => {
    expect(table).toBe("organizer_access");
    return {
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: { password_hash: hash } }) }),
      }),
      update: (payload: { password_hash: string }) => ({
        eq: () => ({
          eq: (_: string, old: string) => ({
            select: () => ({
              maybeSingle: async () => {
                if (old !== hash) return { data: null };
                hash = payload.password_hash;
                return { data: { id: "main" } };
              },
            }),
          }),
        }),
      }),
    };
  });
});
it("sem sessão, a raiz fica bloqueada e a consulta administrativa e os links exigem autorização", async () => {
  expect(await activeOrganizer()).toBeNull();
  await expect(requireOrganizer()).rejects.toThrow("Acesso restrito");
  await expect(issueClientLink("demo")).rejects.toThrow("Acesso restrito");
  await expect(revokeClientLink("demo")).rejects.toThrow("Acesso restrito");
  await expect(updatePassword(change)).rejects.toThrow("Acesso restrito");
  expect(mocks.from).not.toHaveBeenCalled();
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it("bloqueia troca com senha incorreta, valida a confirmação e invalida sessões antigas na troca", async () => {
  const before = hash;
  expect((await signIn(change.current)).ok).toBe(true);
  const old = { ...session.data };
  expect(passwordChangeSchema.safeParse({ ...change, confirmation: "outra" }).success).toBe(false);
  expect(
    passwordChangeSchema.safeParse({ ...change, next: "abc", confirmation: "abc" }).success,
  ).toBe(false);
  expect((await updatePassword({ ...change, current: "errada" })).error).toBeTruthy();
  expect(hash).toBe(before);
  expect((await updatePassword(passwordChangeSchema.parse(change))).error).toBeNull();
  expect(verifyPassword(change.next, hash)).toBe(true);
  expect(await activeOrganizer()).toBeTruthy();
  session.data = old;
  expect(await activeOrganizer()).toBeNull();
  expect((await signIn(change.current)).ok).toBe(false);
  expect((await signIn(change.next)).ok).toBe(true);
});
it("limita acessos sem armazenar IP ou senhas no contador e usa limites distintos para pedidos", async () => {
  mocks.rpc.mockResolvedValue({ data: false, error: null });
  expect(await signIn(change.current)).toEqual({ ok: false, limited: true });
  expect(mocks.from).not.toHaveBeenCalled();
  expect(await allowAttempt("order")).toBe(false);
  expect(mocks.rpc.mock.calls[0]![1]._key).not.toBe(mocks.rpc.mock.calls[1]![1]._key);
  expect(JSON.stringify(mocks.rpc.mock.calls)).not.toContain("192.0.2.10");
  expect(JSON.stringify(mocks.rpc.mock.calls)).not.toContain(change.current);
});
it("permite emitir e revogar só o link da ficha selecionada", async () => {
  await signIn(change.current);
  mocks.rpc.mockResolvedValueOnce({ data: "test-token" });
  expect(await issueClientLink("demo")).toEqual("test-token");
  const eq = vi.fn(async () => ({ error: null }));
  mocks.from.mockImplementation((table: string) =>
    table === "client_links"
      ? { delete: () => ({ eq }) }
      : {
          select: () => ({
            eq: () => ({ maybeSingle: async () => ({ data: { password_hash: hash } }) }),
          }),
        },
  );
  await revokeClientLink("demo");
  expect(eq).toHaveBeenCalledWith("client_id", "demo");
});
