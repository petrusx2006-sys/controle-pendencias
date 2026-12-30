import { createHash } from "node:crypto";
import { hashPassword, verifyPassword } from "./password";
import type { PasswordChange } from "./account";
import { allowAttempt } from "./limits.server";
import { setResponseHeader, useSession } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { savePanel } from "./orders.server";
import type { Contact, ContactRow, Data } from "./store";
import { cleanupDeletedClient } from "./client-deletion";

type OrganizerSession = { version?: string };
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
  return useSession<OrganizerSession>(sessionConfig());
}

export async function activeOrganizer() {
  const session = await getOrganizerSession();
  if (!session.data.version) return null;
  const hash = await readPasswordHash();
  if (!hash || session.data.version !== versionOf(hash)) return null;
  return { session, hash };
}

export async function requireOrganizer() {
  const auth = await activeOrganizer();
  if (!auth) throw new Error("Acesso restrito ao organizador.");
  return auth;
}

export async function signIn(password: string) {
  if (!(await allowAttempt("login"))) return { ok: false, limited: true };
  const hash = await readPasswordHash();
  if (!hash || !verifyPassword(password, hash)) return { ok: false, limited: false };
  const session = await getOrganizerSession();
  await session.update({ version: versionOf(hash) });
  return { ok: true, limited: false };
}

export async function updatePassword(input: PasswordChange) {
  const { session, hash } = await requireOrganizer();
  if (!(await allowAttempt("change"))) return { error: "Muitas tentativas. Aguarde 15 minutos." };
  if (!verifyPassword(input.current, hash)) return { error: "Senha atual incorreta." };
  const password_hash = hashPassword(input.next);
  // Uma troca simultânea em outra sessão não deve ser sobrescrita.
  const { data, error } = await supabaseAdmin
    .from("organizer_access")
    .update({ password_hash, updated_at: new Date().toISOString() })
    .eq("id", "main")
    .eq("password_hash", hash)
    .select("id")
    .maybeSingle();
  if (error || !data)
    return { error: "Não foi possível salvar. Entre novamente e confira a senha atual." };
  await session.update({ version: versionOf(password_hash) });
  return { error: null };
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

export async function readPasswordHash() {
  const { data, error } = await supabaseAdmin
    .from("organizer_access")
    .select("password_hash")
    .eq("id", "main")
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
  return (data?.data as unknown as Data | undefined) ?? null;
}

export const writeOrganizerState = savePanel;

export async function readOrganizerContacts(): Promise<ContactRow[]> {
  const { data, error } = await supabaseAdmin
    .from("client_contacts")
    .select(
      "client_id, nome_completo, cpf, rua, numero, bairro, complemento, cidade, estado, cep, submitted_at",
    );
  if (error) throw new Error("Não foi possível carregar os contatos.");
  return (data ?? []) as ContactRow[];
}

export async function writeOrganizerContacts(contacts: Contact[]) {
  if (!contacts.length) return;
  const now = new Date().toISOString();
  const rows = contacts.map((c) => ({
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
    updated_at: now,
  }));
  const { error } = await supabaseAdmin.from("client_contacts").upsert(rows);
  if (error) throw new Error("Não foi possível salvar os contatos.");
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
}
