import { syncAllStockDeliveries } from "./stock-delivery";
import { createHash } from "node:crypto";
import { hashPassword, verifyPassword } from "./password";
import { identity, memberSchema, type PasswordChange } from "./account";
import { allowAttempt } from "./limits.server";
import { setResponseHeader, useSession as getServerSession } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { savePanel, recordActivity, finishClientCleanup } from "./orders.server";
import type { Contact, ContactRow, Data } from "./store";
import { cleanupDeletedClient } from "./client-deletion";

type OrganizerSession = { version?: string; username?: string };
const accountId = (username: string) => (username === "admin" ? "main" : "member:" + username);
const versionOf = (hash: string) => createHash("sha256").update(hash).digest("hex");

function sessionConfig() {
  const password = process.env["SESSION_SECRET"];
  if (!password) throw new Error("A proteção da sessão ainda não está configurada.");
  return {
    password,
    name: "compras-organizer",
    maxAge: 60 * 60 * 12,
    // Partitioned secure cookies work in the embedded preview as well as a
    // standalone tab. Server-function CSRF protection remains enabled.
    cookie: {
      httpOnly: true,
      secure: true,
      sameSite: "none" as const,
      partitioned: true,
      path: "/",
    },
  };
}

export function getOrganizerSession() {
  setResponseHeader("cache-control", "no-store");
  return getServerSession<OrganizerSession>(sessionConfig());
}

export async function activeOrganizer() {
  const session = await getOrganizerSession();
  const { username, version } = session.data;
  // Sessões antigas da senha compartilhada precisam identificar a conta de novo.
  if (!username || !version) return null;
  const hash = await readPasswordHash(username);
  if (!hash || session.data.version !== versionOf(hash)) return null;
  return { session, hash, user: identity(username) };
}

export async function requireOrganizer() {
  const auth = await activeOrganizer();
  if (!auth) throw new Error("Acesso restrito ao organizador.");
  return auth;
}

export async function signIn(password: string, username = "admin") {
  if (!(await allowAttempt("login"))) return { ok: false, limited: true };
  const hash = await readPasswordHash(username);
  if (!hash || !verifyPassword(password, hash)) return { ok: false, limited: false };
  const session = await getOrganizerSession();
  await session.update({ username, version: versionOf(hash) });
  return { ok: true, limited: false };
}

export async function updatePassword(input: PasswordChange) {
  const { session, hash, user } = await requireOrganizer();
  if (!(await allowAttempt("change"))) return { error: "Muitas tentativas. Aguarde 15 minutos." };
  if (!verifyPassword(input.current, hash)) return { error: "Senha atual incorreta." };
  const password_hash = hashPassword(input.next);
  // Uma troca simultânea em outra sessão não deve ser sobrescrita.
  const { data, error } = await supabaseAdmin
    .from("organizer_access")
    .update({ password_hash, updated_at: new Date().toISOString() })
    .eq("id", accountId(user.username))
    .eq("password_hash", hash)
    .select("id")
    .maybeSingle();
  if (error || !data)
    return { error: "Não foi possível salvar. Entre novamente e confira a senha atual." };
  await session.update({ username: user.username, version: versionOf(password_hash) });
  return { error: null };
}

async function requireAdmin() {
  const { user } = await requireOrganizer();
  if (!user.admin) throw new Error("Acesso restrito ao administrador.");
}

export async function listMembers() {
  await requireAdmin();
  const { data, error } = await supabaseAdmin
    .from("organizer_access")
    .select("id")
    .like("id", "member:%")
    .order("id");
  if (error) throw new Error("Não foi possível consultar a equipe.");
  return data.map(({ id }) => identity(id.slice("member:".length)));
}

export async function createMember(input: { username: string; password: string }) {
  await requireAdmin();
  const id = accountId(memberSchema.parse(input.username));
  const { error } = await supabaseAdmin
    .from("organizer_access")
    .insert({ id, password_hash: hashPassword(input.password) });
  if (error?.code === "23505") return { error: "Esse usuário já existe. Use um nome diferente." };
  if (error) throw new Error("Não foi possível criar a conta.");
  return { error: null };
}

export async function removeMember(username: string) {
  await requireAdmin();
  const id = accountId(memberSchema.parse(username));
  const { error } = await supabaseAdmin.from("organizer_access").delete().eq("id", id);
  if (error) throw new Error("Não foi possível remover a conta.");
  return { ok: true };
}

export async function issueClientLink(clientId: string) {
  await requireOrganizer();
  const { data, error } = await supabaseAdmin.rpc("client_link_token", { _client_id: clientId });
  if (error || !data) throw new Error("Não foi possível gerar o link.");
  return data;
}

export async function revokeClientLink(clientId: string) {
  await requireOrganizer();
  const { error } = await supabaseAdmin.from("client_links").delete().eq("client_id", clientId);
  if (error) throw new Error("Não foi possível revogar o link.");
  return { ok: true };
}

export async function readPasswordHash(username: string) {
  const { data, error } = await supabaseAdmin
    .from("organizer_access")
    .select("password_hash")
    .eq("id", accountId(username))
    .maybeSingle();
  if (error) throw new Error("Não foi possível verificar o acesso.");
  return data?.password_hash ?? null;
}

export async function readOrganizerState() {
  const { data, error } = await supabaseAdmin
    .from("app_state")
    .select("data")
    .eq("id", "main")
    .maybeSingle();
  if (error) throw new Error("Não foi possível carregar os pedidos.");
  const state = data?.data as unknown as Data | undefined;
  return state ? syncAllStockDeliveries(state) : null;
}

export const writeOrganizerState = savePanel;

export async function readOrganizerContacts(): Promise<ContactRow[]> {
  const { data, error } = await supabaseAdmin
    .from("client_contacts")
    .select(
      "client_id, nome_completo, cpf, rua, numero, bairro, complemento, cidade, estado, cep, submitted_at, updated_at",
    );
  if (error) throw new Error("Não foi possível carregar os contatos.");
  return (data ?? []) as ContactRow[];
}

export async function writeOrganizerContact(c: Contact, version: string | null, author: string) {
  const state = await readOrganizerState();
  if (!state?.rounds.some((r) => r.clients.some((client) => client.id === c.client_id)))
    return { conflict: true as const };
  const row = {
    client_id: c.client_id,
    nome_completo: c.nome_completo,
    cpf: c.cpf,
    rua: c.rua,
    numero: c.numero,
    bairro: c.bairro,
    complemento: c.complemento,
    cidade: c.cidade,
    estado: c.estado,
    cep: c.cep,
    updated_at: new Date().toISOString(),
  };
  const table = supabaseAdmin.from("client_contacts");
  const query = version
    ? table.update(row).eq("client_id", c.client_id).eq("updated_at", version)
    : table.insert(row);
  const { data, error } = await query.select("updated_at").maybeSingle();
  if (error?.code === "23505" || (!error && !data)) return { conflict: true as const };
  if (error || !data) throw new Error("Não foi possível salvar os contatos.");
  const update = await recordActivity(
    c.client_id,
    author,
    "contact",
    "Dados cadastrais ou endereço",
  );
  return { conflict: false as const, update, version: data.updated_at };
}

export async function cleanupOrganizerClient(id: string) {
  await cleanupDeletedClient(id, {
    readState: readOrganizerState,
    async removeReceipts(clientId) {
      const { deleteStoredReceipts } = await import("./receipt-storage.server");
      await deleteStoredReceipts(clientId);
    },
    async removeLinks(clientId) {
      const { error } = await supabaseAdmin.from("client_links").delete().eq("client_id", clientId);
      if (error) throw new Error("Não foi possível excluir os links do cliente.");
    },
    async removeRequests(clientId) {
      const { error } = await supabaseAdmin
        .from("client_extra_requests")
        .delete()
        .eq("client_id", clientId);
      if (error) throw new Error("Não foi possível excluir as solicitações do cliente.");
    },
    async removeContact(clientId) {
      const { error } = await supabaseAdmin
        .from("client_contacts")
        .delete()
        .eq("client_id", clientId);
      if (error) throw new Error("Não foi possível excluir os contatos do cliente.");
    },
  });
  await finishClientCleanup(id);
}
