import { setResponseHeader, useSession } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import type { Contact, ContactRow, Data } from "./store";
import { cleanupDeletedClient } from "./client-deletion";

type OrganizerSession = { organizer?: boolean };

function sessionConfig() {
  const password = process.env["SESSION_SECRET"];
  if (!password) throw new Error("A proteção da sessão ainda não está configurada.");
  return {
    password,
    name: "compras-organizer",
    maxAge: 60 * 60 * 12,
    // Partitioned secure cookies work in the embedded preview as well as a
    // standalone tab. Server-function CSRF protection remains enabled.
    cookie: { httpOnly: true, secure: true, sameSite: "none" as const, partitioned: true, path: "/" },
  };
}

export function getOrganizerSession() {
  setResponseHeader("cache-control", "no-store");
  return useSession<OrganizerSession>(sessionConfig());
}

export async function requireOrganizer() {
  const session = await getOrganizerSession();
  if (!session.data.organizer) throw new Error("Acesso restrito ao organizador.");
  return session;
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
  const { data, error } = await supabaseAdmin.from("app_state").select("data").eq("id", "main").maybeSingle();
  if (error) throw new Error("Não foi possível carregar os pedidos.");
  return (data?.data as unknown as Data | undefined) ?? null;
}

export async function writeOrganizerState(data: Data) {
  const { error } = await supabaseAdmin.from("app_state").upsert({
    id: "main",
    data: data as unknown as Exclude<Json, null>,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error("Não foi possível salvar os pedidos.");
}

export async function readOrganizerContacts(): Promise<ContactRow[]> {
  const { data, error } = await supabaseAdmin
    .from("client_contacts")
    .select("client_id, nome_completo, cpf, rua, numero, bairro, complemento, cidade, estado, cep, submitted_at");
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

export type ExtraRequestRow = {
  id: string;
  client_id: string;
  product_id: string;
  qty: number;
};

export async function readOrganizerExtraRequests(): Promise<ExtraRequestRow[]> {
  const { data, error } = await supabaseAdmin
    .from("client_extra_requests")
    .select("id, client_id, product_id, qty")
    .order("created_at");
  if (error) throw new Error("Não foi possível carregar os pedidos extras.");
  return (data ?? []) as ExtraRequestRow[];
}

export async function deleteOrganizerExtraRequest(id: string) {
  const { error } = await supabaseAdmin.from("client_extra_requests").delete().eq("id", id);
  if (error) throw new Error("Não foi possível atualizar o pedido extra.");
}

export async function cleanupOrganizerClient(id: string) {
  await cleanupDeletedClient(id, {
    readState: readOrganizerState,
    async removeLinks(clientId) {
      const { error } = await supabaseAdmin.from("client_links").delete().eq("client_id", clientId);
      if (error) throw new Error("Não foi possível excluir os links do cliente.");
    },
    async removeRequests(clientId) {
      const { error } = await supabaseAdmin.from("client_extra_requests").delete().eq("client_id", clientId);
      if (error) throw new Error("Não foi possível excluir as solicitações do cliente.");
    },
    async removeContact(clientId) {
      const { error } = await supabaseAdmin.from("client_contacts").delete().eq("client_id", clientId);
      if (error) throw new Error("Não foi possível excluir os contatos do cliente.");
    },
  });
}

