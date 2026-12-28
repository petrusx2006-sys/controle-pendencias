import { describe, expect, it } from "vitest";
import { matchesClientSearch } from "@/lib/client-search";

const client = { name: "Ana Maria", telefone: "(92) 98123-4567", cpf: "529.982.247-25" };

describe("Busca de clientes", () => {
  it("continua encontrando pelo nome sem diferenciar maiúsculas", () => {
    expect(matchesClientSearch(client, " MARIA ")).toBe(true);
    expect(matchesClientSearch(client, "João")).toBe(false);
  });
  it("encontra telefone inteiro ou parcial com ou sem pontuação", () => {
    for (const query of ["92981234567", "(92) 98123-4567", "98123", "4567"]) {
      expect(matchesClientSearch(client, query)).toBe(true);
    }
    expect(matchesClientSearch(client, "11999999999")).toBe(false);
  });
  it("encontra CPF inteiro ou parcial com ou sem pontuação", () => {
    for (const query of ["52998224725", "529.982.247-25", "982.247"]) {
      expect(matchesClientSearch(client, query)).toBe(true);
    }
    expect(matchesClientSearch(client, "11111111111")).toBe(false);
  });
  it("não trata pontuação ou texto misturado como contato e aceita campos ausentes", () => {
    expect(matchesClientSearch(client, "...")).toBe(false);
    expect(matchesClientSearch(client, "nome529")).toBe(false);
    expect(matchesClientSearch({ name: "Ana" }, "529")).toBe(false);
    expect(matchesClientSearch(client, " ")).toBe(true);
  });
});