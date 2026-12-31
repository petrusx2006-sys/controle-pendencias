import { recordActivity } from "./orders.server";
import { readOrganizerState, requireOrganizer } from "./organizer.server";
import {
  listStoredReceipts,
  readStoredReceipt,
  deleteStoredReceipts,
  storeReceipt,
} from "./receipt-storage.server";
import { detectReceipt, sizeError } from "./receipts";

async function exists(id: string) {
  const state = await readOrganizerState();
  return state?.rounds.some((round) => round.clients.some((client) => client.id === id)) ?? false;
}

async function authorize(id: string) {
  const { user } = await requireOrganizer();
  if (!(await exists(id))) throw new Error("Ficha indisponível.");
  return user;
}

export async function listForClient(id: string) {
  await authorize(id);
  return listStoredReceipts(id);
}

export async function attachReceipt(form: FormData) {
  const { user } = await requireOrganizer();
  const id = form.get("clientId");
  const file = form.get("file");
  if (typeof id !== "string" || !id || id.length > 100 || !file || typeof file === "string")
    return { error: "Selecione um arquivo." } as const;
  const message = sizeError(file.size);
  if (message) return { error: message } as const;
  if (!(await exists(id)))
    return { error: "Aguarde a ficha ser salva antes de anexar o comprovante." } as const;
  const bytes = await file.arrayBuffer();
  const ext = detectReceipt(new Uint8Array(bytes));
  if (!ext)
    return { error: "Formato não reconhecido. Escolha um PDF ou uma imagem compatível." } as const;
  const receipt = await storeReceipt(id, ext, bytes);
  // A ficha pode ter sido excluída em outra aba durante o upload.
  if (!(await exists(id))) {
    await deleteStoredReceipts(id, [receipt.name]);
    return { error: "Esta ficha foi excluída." } as const;
  }
  try {
    await recordActivity(id, user.name, "receipt", "Comprovante anexado");
  } catch {
    await deleteStoredReceipts(id, [receipt.name]);
    return { error: "Não foi possível registrar o comprovante. Tente novamente." } as const;
  }
  return { receipt } as const;
}

export async function downloadForClient(id: string, name: string) {
  await authorize(id);
  return readStoredReceipt(id, name);
}
export async function removeForClient(id: string, name: string) {
  const user = await authorize(id);
  if (!(await listStoredReceipts(id)).some((file) => file.name === name))
    throw new Error("Comprovante indisponível.");
  await deleteStoredReceipts(id, [name]);
  await recordActivity(id, user.name, "receipt", "Comprovante excluído");
  return { ok: true };
}
