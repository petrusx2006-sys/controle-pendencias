import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { receiptPattern } from "./receipts";

const client = z.object({ clientId: z.string().min(1).max(100) });
const target = client.extend({ name: z.string().regex(receiptPattern) });

export const listReceipts = createServerFn({ method: "POST" })
  .validator(client)
  .handler(async ({ data }) => {
    const { listForClient } = await import("./receipts.server");
    return listForClient(data.clientId);
  });
export const uploadReceipt = createServerFn({ method: "POST" })
  .validator((value: FormData) => {
    if (!(value instanceof FormData)) throw new Error("Arquivo inválido.");
    return value;
  })
  .handler(async ({ data }) => {
    const { attachReceipt } = await import("./receipts.server");
    return attachReceipt(data);
  });
export const fetchReceipt = createServerFn({ method: "POST" })
  .validator(target)
  .handler(async ({ data }) => {
    const { downloadForClient } = await import("./receipts.server");
    return downloadForClient(data.clientId, data.name);
  });
export const deleteReceipt = createServerFn({ method: "POST" })
  .validator(target)
  .handler(async ({ data }) => {
    const { removeForClient } = await import("./receipts.server");
    return removeForClient(data.clientId, data.name);
  });
