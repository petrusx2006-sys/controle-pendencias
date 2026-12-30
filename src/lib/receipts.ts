export const receiptLimit = 10 * 1024 * 1024;
export const receiptTypes = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  heif: "image/heif",
  avif: "image/avif",
} as const;

export const receiptAccept = Object.values(receiptTypes).join(",") + ",.heic,.heif,.avif";
export const receiptPattern =
  /^\d{13}-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpg|png|webp|gif|heic|heif|avif)$/;
export type Receipt = { name: string; size: number };

export function receiptMime(name: string) {
  if (!receiptPattern.test(name)) throw new Error("Comprovante inválido.");
  return receiptTypes[name.split(".")[1] as keyof typeof receiptTypes];
}

export function sizeError(size: number) {
  if (!size) return "O arquivo está vazio.";
  if (size > receiptLimit) return "Escolha um arquivo de até 10 MB.";
  return "";
}

// A extensão final vem do conteúdo. Não usar o nome enviado como caminho no armazenamento.
export function detectReceipt(bytes: Uint8Array): keyof typeof receiptTypes | null {
  const head = String.fromCharCode(...bytes.slice(0, 32));
  if (head.startsWith("%PDF-") && String.fromCharCode(...bytes.slice(-2048)).includes("%%EOF"))
    return "pdf";
  if (head.startsWith("\xff\xd8\xff")) return "jpg";
  if (head.startsWith("\x89PNG\r\n\x1a\n")) return "png";
  if (head.startsWith("RIFF") && head.slice(8, 12) === "WEBP") return "webp";
  if (/^GIF8[79]a/.test(head)) return "gif";
  if (head.slice(4, 8) === "ftyp") {
    const brand = head.slice(8, 12);
    if (["heic", "heix", "hevc", "hevx"].includes(brand)) return "heic";
    if (["mif1", "msf1"].includes(brand)) return "heif";
    if (["avif", "avis"].includes(brand)) return "avif";
  }
  return null;
}
