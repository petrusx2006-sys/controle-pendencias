import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/catalogo/$file")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { readImage } = await import("@/lib/product-images.server");
        return readImage(params.file);
      },
    },
  },
});
