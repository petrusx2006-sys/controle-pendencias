import { z } from "zod";

const quantity = z.number().int().min(1).max(100000);
const identifier = z.string().min(1).max(100);
const requestId = z.string().uuid();
export const inventoryAction = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("adjustment"),
    requestId,
    productId: identifier,
    delta: z
      .number()
      .int()
      .min(-100000)
      .max(100000)
      .refine((n) => n !== 0),
    reason: z.string().trim().max(200).optional(),
  }),
  z.object({
    kind: z.literal("release"),
    requestId,
    clientId: identifier,
    lines: z
      .array(z.object({ itemId: identifier, qty: quantity }))
      .min(1)
      .max(100),
  }),
  z.object({
    kind: z.literal("return"),
    requestId,
    clientId: identifier,
    itemId: identifier,
    qty: quantity,
    reason: z.string().trim().min(3, "Informe o motivo da devolução.").max(200),
  }),
]);
export type InventoryAction = z.infer<typeof inventoryAction>;
