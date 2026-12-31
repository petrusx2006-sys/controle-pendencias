import { createServerFn } from "@tanstack/react-start";
import { inventoryAction } from "./inventory";

export const readInventory = createServerFn({ method: "GET" }).handler(async () => {
  const { requireOrganizer, readOrganizerState } = await import("./organizer.server");
  await requireOrganizer();
  const state = await readOrganizerState();
  return state?.inventory ?? { balances: {}, releases: {}, movements: [], operations: [] };
});
export const updateInventory = createServerFn({ method: "POST" })
  .validator(inventoryAction)
  .handler(async ({ data }) => {
    const { requireOrganizer } = await import("./organizer.server");
    const { user } = await requireOrganizer();
    const { changeInventory, InventoryProblem } = await import("./inventory.server");
    try {
      await changeInventory(data, user.name);
      return { ok: true as const };
    } catch (error) {
      if (error instanceof InventoryProblem) return { ok: false as const, error: error.message };
      throw error;
    }
  });
