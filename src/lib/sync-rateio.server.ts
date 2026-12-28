import { createHash, timingSafeEqual } from "node:crypto";
import type { Json } from "@/integrations/supabase/types";
import type { Data } from "./store";
import { prepareSyncBatch, SyncError, syncPayloadSchema, type SyncContacts, type SyncPayload } from "./sync-rateio";

const MAX_BODY_BYTES = 2 * 1024 * 1024;
const headers = { "Cache-Control": "no-store" };

export type SyncRepository = {
  read: () => Promise<{ data: Data; updatedAt: string } | null>;
  commit: (data: Data, contacts: SyncContacts, updatedAt: string) => Promise<void>;
};

export function validSyncBearer(authorization: string | null, secret: string): boolean {
  const match = authorization?.match(/^Bearer ([^\s]+)$/i);
  const token = match?.[1];
  if (!secret || !token) return false;
  return timingSafeEqual(createHash("sha256").update(token).digest(), createHash("sha256").update(secret).digest());
}

async function readPayload(request: Request): Promise<SyncPayload> {
  if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
    throw new SyncError(415, "Envie um corpo JSON.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new SyncError(400, "Corpo JSON obrigatório.");
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    bytes += chunk.value.byteLength;
    if (bytes > MAX_BODY_BYTES) { await reader.cancel(); throw new SyncError(413, "Corpo excede o limite de 2 MB."); }
    chunks.push(chunk.value);
  }
  const buffer = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) { buffer.set(chunk, offset); offset += chunk.byteLength; }
  let body: unknown;
  try { body = JSON.parse(new TextDecoder().decode(buffer)); }
  catch { throw new SyncError(400, "JSON inválido."); }
  const parsed = syncPayloadSchema.safeParse(body);
  if (!parsed.success) throw new SyncError(400, "Dados de sincronização inválidos.");
  return parsed.data;
}

async function adminRepository(): Promise<SyncRepository> {
  // Caller authentication is checked before this privileged module is loaded.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return {
    async read() {
      const { data, error } = await supabaseAdmin.from("app_state").select("data, updated_at").eq("id", "main").maybeSingle();
      if (error) throw new SyncError(500, "Não foi possível carregar as rodadas.");
      if (!data) return null;
      const blob = data.data as unknown as Data;
      if (!Array.isArray(blob.rounds)) throw new SyncError(500, "Dados de rodadas indisponíveis.");
      return { data: blob, updatedAt: data.updated_at };
    },
    async commit(data, contacts, updatedAt) {
      const { error } = await supabaseAdmin.rpc("commit_rateio_sync", {
        _data: data as unknown as Json,
        _contacts: contacts as unknown as Json,
        _expected_updated_at: updatedAt,
      });
      if (error?.code === "40001") throw new SyncError(409, "Os pedidos mudaram durante a sincronização. Reenvie a solicitação.");
      if (error) throw new SyncError(500, "Não foi possível salvar a sincronização.");
    },
  };
}

export async function handleSyncRateio(request: Request, options?: { secret: string; repository: () => Promise<SyncRepository> }): Promise<Response> {
  const secret = options?.secret ?? process.env["SYNC_SECRET"];
  if (!secret) return Response.json({ error: "Integração ainda não configurada." }, { status: 503, headers });
  if (!validSyncBearer(request.headers.get("authorization"), secret)) {
    return Response.json({ error: "Não autorizado." }, { status: 401, headers: { ...headers, "WWW-Authenticate": "Bearer" } });
  }
  try {
    if (new URL(request.url).search) throw new SyncError(400, "Esta rota não aceita parâmetros na URL.");
    if (request.method !== "GET" && request.method !== "POST") return Response.json({ error: "Método não permitido." }, { status: 405, headers: { ...headers, Allow: "GET, POST" } });
    const payload = request.method === "POST" ? await readPayload(request) : null;
    const repository = await (options?.repository ?? adminRepository)();
    const current = await repository.read();
    if (request.method === "GET") {
      return Response.json({ rounds: current?.data.rounds.map((r) => ({ id: r.id, name: r.name })) ?? [] }, { headers });
    }
    if (!current || !payload) throw new SyncError(404, "Rodada não encontrada.");
    const batch = prepareSyncBatch(current.data, payload);
    await repository.commit(batch.data, batch.contacts, current.updatedAt);
    return Response.json({
      ok: true,
      round_id: payload.round_id,
      products_synced: payload.products?.length ?? 0,
      clients_synced: payload.clients.length,
      contacts_synced: batch.contacts.length,
    }, { headers });
  } catch (error) {
    return Response.json({ error: error instanceof SyncError ? error.message : "Não foi possível concluir a sincronização." }, { status: error instanceof SyncError ? error.status : 500, headers });
  }
}