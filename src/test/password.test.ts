import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/password";

describe("senha do organizador", () => {
  it("aceita somente a senha correta e não guarda o texto digitado", () => {
    const stored = hashPassword("compra-segura");
    expect(stored).not.toContain("compra-segura");
    expect(stored).toMatch(/^[a-f0-9]{32}:[a-f0-9]{64}$/);
    expect(verifyPassword("compra-segura", stored)).toBe(true);
    expect(verifyPassword("outra-senha", stored)).toBe(false);
  });

  it("gera sal aleatório diferente a cada hash", () => {
    const first = hashPassword("compra-segura");
    const second = hashPassword("compra-segura");
    expect(first).not.toBe(second);
    expect(verifyPassword("compra-segura", first)).toBe(true);
    expect(verifyPassword("compra-segura", second)).toBe(true);
  });

  it("rejeita entradas vazias, longas demais ou registros adulterados", () => {
    const stored = hashPassword("compra-segura");
    expect(verifyPassword("", stored)).toBe(false);
    expect(verifyPassword("a".repeat(129), stored)).toBe(false);
    expect(verifyPassword("qualquer", "texto-sem-formato")).toBe(false);
    expect(verifyPassword("qualquer", "curto:00")).toBe(false);
    expect(verifyPassword("qualquer", "pbkdf2$100000$00$00")).toBe(false);
  });
});
