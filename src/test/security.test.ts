import { beforeEach, expect, it, vi } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/password";
import {
  activeOrganizer,
  createMember,
  listMembers,
  removeMember,
  requireOrganizer,
  issueClientLink,
  revokeClientLink,
  signIn,
  updatePassword,
} from "@/lib/organizer.server";
import { allowAttempt } from "@/lib/limits.server";
import { passwordChangeSchema, createMemberSchema } from "@/lib/account";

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

it("só o administrador cria e revoga contas, e cada senha vale para um usuário", async () => {
  const accounts = new Map([["main", hash]]);
  mocks.from.mockImplementation(() => ({
    select: () => ({
      eq: (_: string, id: string) => ({
        maybeSingle: async () => ({
          data: accounts.has(id) ? { password_hash: accounts.get(id) } : null,
        }),
      }),
      like: () => ({
        order: async () => ({
          data: [...accounts.keys()].filter((id) => id.startsWith("member:")).map((id) => ({ id })),
        }),
      }),
    }),
    insert: async (row: { id: string; password_hash: string }) => {
      if (accounts.has(row.id)) return { error: { code: "23505" } };
      accounts.set(row.id, row.password_hash);
      return { error: null };
    },
    delete: () => ({
      eq: async (_: string, id: string) => {
        accounts.delete(id);
        return { error: null };
      },
    }),
    update: (row: { password_hash: string }) => ({
      eq: (_: string, id: string) => ({
        eq: () => ({
          select: () => ({
            maybeSingle: async () => {
              accounts.set(id, row.password_hash);
              return { data: { id } };
            },
          }),
        }),
      }),
    }),
  }));
  const input = createMemberSchema.parse({
    username: " Ana   SILVA ",
    password: "credencial-ficticia",
  });
  expect(input.username).toBe("ana silva");
  expect(createMemberSchema.safeParse({ ...input, username: "ADMIN" }).success).toBe(false);
  await expect(createMember(input)).rejects.toThrow("restrito");
  await signIn(change.current);
  const admin = { ...session.data };
  expect((await createMember(input)).error).toBeNull();
  expect((await createMember(input)).error).toMatch(/existe/);
  expect(await listMembers()).toEqual([{ name: "Ana Silva", username: "ana silva", admin: false }]);
  expect(accounts.get("member:ana silva")).not.toBe(input.password);
  expect((await signIn(change.current, input.username)).ok).toBe(false);
  await signIn(input.password, input.username);
  expect((await requireOrganizer()).user.name).toBe("Ana Silva");
  await expect(listMembers()).rejects.toThrow("administrador");
  await expect(createMember(input)).rejects.toThrow("administrador");
  await expect(removeMember("admin")).rejects.toThrow("administrador");
  await updatePassword({ ...change, current: input.password });
  expect(accounts.get("main")).toBe(hash);
  expect(verifyPassword(change.next, accounts.get("member:ana silva")!)).toBe(true);
  const member = { ...session.data };
  session.data = admin;
  await removeMember(input.username);
  session.data = member;
  expect(await activeOrganizer()).toBeNull();
});
