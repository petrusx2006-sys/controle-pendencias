import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { appName, brandMeta } from "@/lib/site-brand";

it("usa um endereço público da própria instalação sem o token do cliente", () => {
  const tags = brandMeta(appName, "Pedidos", "https://painel.example/cadastro/privado?teste=1");
  for (const field of ["og:image", "twitter:image"]) {
    expect(tags.find((t) => (t.property ?? t.name) === field)?.content).toBe(
      "https://painel.example/controle-pendencias-ficha.jpg",
    );
  }
  expect(JSON.stringify(tags)).not.toContain("privado");
});

it.each([
  ["pendencias", "/"],
  ["pedido", "/pedido"],
])("abre a página correta no atalho %s", (file, start) => {
  const manifest = JSON.parse(readFileSync("public/" + file + ".webmanifest", "utf8"));
  expect(manifest.start_url).toBe(start);
  expect(manifest.name).toContain(appName);
  expect(manifest.icons).toHaveLength(2);
  for (const icon of manifest.icons) {
    const png = readFileSync("public" + icon.src);
    expect(png.readUInt32BE(16) + "x" + png.readUInt32BE(20)).toBe(icon.sizes);
  }
});
