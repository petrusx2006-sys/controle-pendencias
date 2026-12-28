import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/sync-rateio")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { handleSyncRateio } = await import("@/lib/sync-rateio.server");
        return handleSyncRateio(request);
      },
      POST: async ({ request }) => {
        const { handleSyncRateio } = await import("@/lib/sync-rateio.server");
        return handleSyncRateio(request);
      },
    },
  },
});