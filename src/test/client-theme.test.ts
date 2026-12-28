import { describe, expect, it } from "vitest";
import { usesConexaoChinaTheme } from "@/lib/client-theme";

describe("tema do link do cliente", () => {
  it.each(["1ª Compra Coletiva", "2ª Compra Coletiva"])("mantém o visual antigo em %s", (name) => {
    expect(usesConexaoChinaTheme(name)).toBe(false);
  });

  it.each(["2ª Compra China de Verdade", "3ª Compra Coletiva", "4ª Compra Coletiva"])("usa a identidade visual de marca em %s", (name) => {
    expect(usesConexaoChinaTheme(name)).toBe(true);
  });
});
