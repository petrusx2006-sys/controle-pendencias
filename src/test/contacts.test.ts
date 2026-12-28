import { describe, expect, it } from "vitest";
import { isValidCpf } from "@/lib/cpf";
import { validateExtraRequestId, validateOrganizerContacts } from "@/lib/organizer.functions";
import { mergeContacts, newClient, splitContacts, type Data } from "@/lib/store";

const data = (): Data => ({
  rounds: [{ id: "r1", name: "Teste", products: [], clients: [{ ...newClient("Ana"), id: "c1", cpf: "529.982.247-25", rua: "Rua A", enviadoEm: "2026-10-23" }] }],
});

describe("CPF e endereço separados dos pedidos", () => {
  it("tira CPF e endereço dos pedidos salvos e leva para os contatos", () => {
    const { blob, contacts } = splitContacts(data());
    const c = blob.rounds[0]!.clients[0]!;
    expect(c.cpf).toBeUndefined();
    expect(c.rua).toBeUndefined();
    expect(c.enviadoEm).toBeUndefined();
    expect(contacts[0]).toMatchObject({ client_id: "c1", cpf: "529.982.247-25", rua: "Rua A", cep: "" });
  });

  it("o endereço enviado pelo cliente aparece na ficha dele", () => {
    const { blob } = splitContacts(data());
    const merged = mergeContacts(blob, [{ client_id: "c1", nome_completo: "Ana Maria", cpf: "1", rua: "Rua B", numero: "10", bairro: "Centro", complemento: "", cidade: "Manaus", estado: "AM", cep: "69000-000", submitted_at: "2026-10-23T15:00:00Z" }]);
    const c = merged.rounds[0]!.clients[0]!;
    expect(c.rua).toBe("Rua B");
    expect(c.cidade).toBe("Manaus");
    expect(c.enviadoEm).toBe("2026-10-23T15:00:00Z");
    expect(c.name).toBe("Ana");
  });

  it("valida os dígitos do CPF", () => {
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("529.982.247-24")).toBe(false);
    expect(isValidCpf("111.111.111-11")).toBe(false);
  });

  it("rejeita contatos inválidos antes de gravar pela sessão do organizador", () => {
    const valid = splitContacts(data()).contacts;
    expect(validateOrganizerContacts({ contacts: valid })).toEqual({ contacts: valid });
    expect(() => validateOrganizerContacts({ contacts: [{ ...valid[0]!, client_id: "   " }] })).toThrow("Identificador de cliente inválido.");
    expect(() => validateOrganizerContacts({ contacts: [{ ...valid[0]!, rua: "x".repeat(201) }] })).toThrow("Campo de contato inválido.");
  });

  it("aceita somente UUID válido ao confirmar ou recusar pedido extra", () => {
    const id = "550e8400-e29b-41d4-a716-446655440000";
    expect(validateExtraRequestId({ id })).toEqual({ id });
    expect(() => validateExtraRequestId({ id: "invalido" })).toThrow("Pedido extra inválido.");
  });
});
