import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { validImage } from "./product-art";
import type { Data } from "./store";

// O acesso público é apenas por UUID individual. Nunca consultar o espaço dos comprovantes.
const bucket = "catalog-thumbnails";
const limit = 512 * 1024;
export async function saveImage(file: FormDataEntryValue | null) {
  const { requireOrganizer } = await import("./organizer.server");
  await requireOrganizer();
  if (
    !file ||
    typeof file === "string" ||
    file.type !== "image/jpeg" ||
    file.size < 16 ||
    file.size > limit
  )
    throw new Error("Miniatura inválida.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (
    bytes[0] !== 255 ||
    bytes[1] !== 216 ||
    bytes[2] !== 255 ||
    bytes.at(-2) !== 255 ||
    bytes.at(-1) !== 217
  )
    throw new Error("JPEG inválido.");
  const storage = supabaseAdmin.storage;
  const info = await storage.getBucket(bucket);
  if (
    info.error &&
    (info.error.status === 404 ||
      info.error.statusCode === "404" ||
      /bucket not found/i.test(info.error.message))
  ) {
    const created = await storage.createBucket(bucket, {
      public: false,
      allowedMimeTypes: ["image/jpeg"],
      fileSizeLimit: limit,
    });
    if (created.error && (await storage.getBucket(bucket)).data?.public !== false)
      throw new Error("Armazenamento indisponível.");
  } else if (info.data?.public !== false) throw new Error("Armazenamento indisponível.");
  const name = crypto.randomUUID() + ".jpg";
  const { error } = await storage
    .from(bucket)
    .upload(name, bytes, { contentType: "image/jpeg", upsert: false });
  if (error) throw new Error("Não foi possível salvar a imagem.");
  return name;
}

export async function readImage(name: string) {
  if (!validImage(name)) return new Response(null, { status: 404 });
  const { data, error } = await supabaseAdmin.storage.from(bucket).download(name);
  if (error || !data) return new Response(null, { status: 404 });
  return new Response(data, {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}

function imageKeys(data: Data) {
  return new Set(
    data.rounds
      .flatMap((r) => r.products.flatMap((p) => [p.art?.box, p.art?.unit]))
      .filter(validImage),
  );
}
export async function removeUnusedImages(previous: Data, current: Data) {
  const keep = imageKeys(current);
  const unused = [...imageKeys(previous)].filter((name) => !keep.has(name));
  if (!unused.length) return;
  const { error } = await supabaseAdmin.storage.from(bucket).remove(unused);
  if (error) throw new Error("Limpeza de miniaturas pendente.");
}
