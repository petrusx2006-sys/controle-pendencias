import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { receiptTypes, receiptLimit, receiptPattern, receiptMime, type Receipt } from "./receipts";

const bucketId = "order-receipts";
const folder = (id: string) => createHash("sha256").update(id).digest("hex");

async function privateStorage(create = false) {
  const storage = supabaseAdmin.storage;
  const { data, error } = await storage.getBucket(bucketId);
  if (error) {
    if (
      error.status !== 404 &&
      error.statusCode !== "404" &&
      !/bucket not found/i.test(error.message)
    )
      throw new Error("Armazenamento indisponível.");
    if (!create) return null;
    const created = await storage.createBucket(bucketId, {
      public: false,
      fileSizeLimit: receiptLimit,
      allowedMimeTypes: Object.values(receiptTypes),
    });
    if (created.error) {
      // Outra ficha pode ter criado o espaço enquanto o arquivo era enviado.
      const check = await storage.getBucket(bucketId);
      if (check.data?.public !== false)
        throw new Error("Não foi possível iniciar o armazenamento privado.");
    }
  } else if (data.public !== false) throw new Error("Armazenamento sem proteção.");
  return storage.from(bucketId);
}

export async function listStoredReceipts(id: string) {
  const store = await privateStorage();
  const files: Receipt[] = [];
  if (!store) return files;
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await store.list(folder(id), {
      limit: 100,
      offset,
      sortBy: { column: "name", order: "desc" },
    });
    if (error) throw new Error("Não foi possível listar os comprovantes.");
    for (const file of data)
      if (receiptPattern.test(file.name))
        files.push({ name: file.name, size: Number(file.metadata?.size ?? 0) });
    if (data.length < 100) return files;
  }
}

export async function storeReceipt(id: string, ext: keyof typeof receiptTypes, bytes: ArrayBuffer) {
  const store = await privateStorage(true);
  if (!store) throw new Error("Armazenamento indisponível.");
  const name = Date.now() + "-" + crypto.randomUUID() + "." + ext;
  const { error } = await store.upload(folder(id) + "/" + name, bytes, {
    contentType: receiptTypes[ext],
    cacheControl: "0",
    upsert: false,
  });
  if (error) throw new Error("Falha ao anexar comprovante.");
  return { name, size: bytes.byteLength };
}

export async function readStoredReceipt(id: string, name: string) {
  const mime = receiptMime(name);
  const store = await privateStorage();
  if (!store) throw new Error("Comprovante indisponível.");
  const { data, error } = await store.download(folder(id) + "/" + name);
  if (error) throw new Error("Não foi possível abrir o comprovante.");
  return new Response(data, {
    headers: {
      "Content-Type": mime,
      "Content-Disposition": "attachment",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function deleteStoredReceipts(id: string, names?: string[]) {
  const targets = names ?? (await listStoredReceipts(id)).map((f) => f.name);
  if (!targets.length) return;
  const store = await privateStorage();
  if (!store) return;
  for (let i = 0; i < targets.length; i += 100) {
    const paths = targets.slice(i, i + 100).map((name) => {
      receiptMime(name);
      return folder(id) + "/" + name;
    });
    const { error } = await store.remove(paths);
    if (error) throw new Error("Não foi possível remover os comprovantes.");
  }
}
