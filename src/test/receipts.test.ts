import { beforeEach, expect, it, vi } from "vitest";
import { Blob as NodeBlob } from "node:buffer";
import {
  attachReceipt,
  listForClient,
  downloadForClient,
  removeForClient,
} from "@/lib/receipts.server";
import { deleteStoredReceipts } from "@/lib/receipt-storage.server";
import { receiptLimit, detectReceipt } from "@/lib/receipts";

const mocks = vi.hoisted(() => ({
  requireOrganizer: vi.fn(),
  recordActivity: vi.fn(),
  readOrganizerState: vi.fn(),
  getBucket: vi.fn(),
  createBucket: vi.fn(),
  from: vi.fn(),
}));
vi.mock("@/lib/orders.server", () => mocks);
vi.mock("@/lib/organizer.server", () => mocks);
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { storage: mocks } }));
const storage = new Map<string, ArrayBuffer>();
const pdf = new TextEncoder().encode("%PDF-1.7\nexample\n%%EOF");
function form(bytes: Uint8Array = pdf, id = "a", size = bytes.length) {
  const file = new File([new Uint8Array(bytes)], "identificador-privado.pdf", {
    type: "application/pdf",
  });
  Object.defineProperties(file, {
    arrayBuffer: { value: async () => bytes.buffer },
    size: { value: size },
  });
  const f = new FormData();
  f.set("file", file);
  f.set("clientId", id);
  return f;
}
beforeEach(() => {
  storage.clear();
  vi.resetAllMocks();
  mocks.requireOrganizer.mockResolvedValue({ user: { name: "Ana" } });
  mocks.readOrganizerState.mockResolvedValue({ rounds: [{ clients: [{ id: "a" }, { id: "b" }] }] });
  mocks.getBucket.mockResolvedValue({ data: { public: false } });
  mocks.createBucket.mockResolvedValue({ error: null });
  mocks.from.mockReturnValue({
    upload: async (path: string, bytes: ArrayBuffer) => {
      storage.set(path, bytes);
      return { error: null };
    },
    list: async (dir: string) => ({
      data: [...storage.keys()]
        .filter((k) => k.startsWith(dir + "/"))
        .map((k) => ({ name: k.split("/")[1], metadata: { size: storage.get(k)!.byteLength } })),
    }),
    download: async (path: string) =>
      storage.has(path) ? { data: new NodeBlob([storage.get(path)!]) } : { error: "missing" },
    remove: async (paths: string[]) => {
      for (const p of paths) storage.delete(p);
      return { error: null };
    },
  });
});
it("cria armazenamento privado e mantém arquivos de clientes separados, sem usar nomes pessoais", async () => {
  mocks.getBucket.mockResolvedValueOnce({ error: { message: "Bucket not found", status: 404 } });
  await attachReceipt(form());
  expect(mocks.createBucket).toHaveBeenCalledWith(
    "order-receipts",
    expect.objectContaining({ public: false, fileSizeLimit: receiptLimit }),
  );
  expect([...storage.keys()][0]).not.toContain("privado");
  const [item] = await listForClient("a");
  expect(item!.name).toMatch(/\.pdf$/);
  expect(await listForClient("b")).toEqual([]);
  await expect(downloadForClient("b", item!.name)).rejects.toThrow();
  const response = await downloadForClient("a", item!.name);
  expect(response.headers.get("content-type")).toBe("application/pdf");
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(await response.text()).toContain("%PDF-");
  await removeForClient("a", item!.name);
  expect(storage.size).toBe(0);
  expect(mocks.recordActivity.mock.calls.map((call) => call[3])).toEqual([
    "Comprovante anexado",
    "Comprovante excluído",
  ]);
});
it("aceita comprovantes de imagem, vários arquivos e limpa só a ficha excluída", async () => {
  const image = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);
  expect(detectReceipt(Uint8Array.of(255, 216, 255, 224))).toBe("jpg");
  expect(detectReceipt(new TextEncoder().encode("RIFFabcdWEBP"))).toBe("webp");
  await attachReceipt(form(image));
  await attachReceipt(form());
  await attachReceipt(form(pdf, "b"));
  expect((await listForClient("a")).map((f) => f.name.split(".")[1]).sort()).toEqual([
    "pdf",
    "png",
  ]);
  await deleteStoredReceipts("a");
  expect(await listForClient("a")).toHaveLength(0);
  expect(await listForClient("b")).toHaveLength(1);
});
it("recusa arquivo disfarçado, grande, vazio, ficha ausente, caminho externo e bucket público", async () => {
  expect(await attachReceipt(form(new TextEncoder().encode("<html>")))).toHaveProperty("error");
  expect(await attachReceipt(form(pdf, "a", receiptLimit + 1))).toHaveProperty("error");
  expect(await attachReceipt(form(pdf, "a", 0))).toHaveProperty("error");
  expect(await attachReceipt(form(pdf, "missing"))).toHaveProperty("error");
  await expect(downloadForClient("a", "../b/document.pdf")).rejects.toThrow();
  mocks.getBucket.mockResolvedValue({ data: { public: true } });
  await expect(attachReceipt(form())).rejects.toThrow();
  expect(storage.size).toBe(0);
});
it("bloqueia todas as operações sem sessão", async () => {
  mocks.requireOrganizer.mockRejectedValue(new Error("Acesso restrito"));
  for (const call of [
    () => listForClient("a"),
    () => attachReceipt(form()),
    () => downloadForClient("a", "exemplo"),
    () => removeForClient("a", "exemplo"),
  ])
    await expect(call()).rejects.toThrow("Acesso restrito");
  expect(mocks.getBucket).not.toHaveBeenCalled();
});
it("remove o envio se a ficha for excluída durante o upload", async () => {
  mocks.readOrganizerState
    .mockResolvedValueOnce({ rounds: [{ clients: [{ id: "a" }] }] })
    .mockResolvedValueOnce({ rounds: [] });
  expect(await attachReceipt(form())).toHaveProperty("error");
  expect(storage.size).toBe(0);
});
