import { createServerFn } from "@tanstack/react-start";

export const uploadProductImage = createServerFn({ method: "POST" })
  .validator((data: FormData) => {
    if (!(data instanceof FormData)) throw new Error("Arquivo inválido.");
    return data;
  })
  .handler(async ({ data }) => {
    const { saveImage } = await import("./product-images.server");
    return saveImage(data.get("image"));
  });
