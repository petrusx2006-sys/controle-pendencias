import { describe, expect, it, vi } from "vitest";
import { handleSyncRateio, validSyncBearer, type SyncRepository } from "@/lib/sync-rateio.server";
import { prepareSync, prepareSyncBatch, SyncError, syncPayloadSchema } from "@/lib/sync-rateio";
import type { Data } from "@/lib/store";

const data: Data = { importedRounds: ["preserved"], rounds: [
  { id: "round-a", name: "Compra A", products: [{ id: "product-a", name: "Produto A", price: 25 }], mixFee: 0, clients: [
    { id: "client-a", name: "Ana", frete: 40, imposto: null, outras: null, adicional: null, adicionalNota: "", items: [{ id: "item-a", productId: "product-a", qty: 1, type: "L", delivered: true }] },
  ] },
  { id: "round-b", name: "Compra B", products: [], clients: [] },
] };
const payload = { round_id: "round-a", clients: [{ id: "client-a", name: "Ana Silva", items: [{ id: "item-a", productId: "product-a", qty: 2, type: "L" }] }, { id: "client-b", name: "Bia", telefone: "11999999999", items: [{ id: "item-b", productId: "product-a", qty: 1, type: "M" }] }], contacts: [{ client_id: "client-b", cpf: "52998224725", rua: "Rua das Flores", numero: "12", cidade: "São Paulo", estado: "SP", cep: "01001000" }] };
const fixtureToken = "integration-test-only";
function request(method: string, body?: unknown, authorization = `Bearer ${fixtureToken}`) {
  return new Request("https://example.test/api/public/sync-rateio", { method, headers: { authorization, "content-type": "application/json" }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
}
function repository() {
  let saved = structuredClone(data);
  const commit = vi.fn<SyncRepository["commit"]>(async (next) => { saved = next; });
  return { read: async () => ({ data: saved, updatedAt: "2026-12-01T00:00:00Z" }), commit };
}

describe("API de sincronização", () => {
  it("recusa Bearer inválido antes de carregar o cliente administrativo", async () => {
    const load = vi.fn();
    const result = await handleSyncRateio(request("GET", undefined, "Bearer invalid-test-token"), { secret: fixtureToken, repository: load });
    expect(result.status).toBe(401);
    expect(load).not.toHaveBeenCalled();
    expect(validSyncBearer(null, fixtureToken)).toBe(false);
  });
  it("permanece bloqueada sem segredo configurado", async () => {
    const load = vi.fn();
    const result = await handleSyncRateio(request("GET"), { secret: "", repository: load });
    expect(result.status).toBe(503);
    expect(load).not.toHaveBeenCalled();
  });
  it("GET retorna somente id e nome das rodadas", async () => {
    const repo = repository();
    const result = await handleSyncRateio(request("GET"), { secret: fixtureToken, repository: async () => repo });
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ rounds: [{ id: "round-a", name: "Compra A" }, { id: "round-b", name: "Compra B" }] });
    expect(repo.commit).not.toHaveBeenCalled();
  });
  it("POST salva clientes, itens e CPF/endereço juntos e permite leitura posterior", async () => {
    const repo = repository();
    const result = await handleSyncRateio(request("POST", payload), { secret: fixtureToken, repository: async () => repo });
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ ok: true, round_id: "round-a", products_synced: 0, clients_synced: 2, contacts_synced: 1 });
    expect(repo.commit).toHaveBeenCalledWith(expect.objectContaining({ rounds: expect.any(Array) }), payload.contacts, "2026-12-01T00:00:00Z");
    const current = await repo.read();
    expect(current.data.rounds[0]?.clients[1]).toMatchObject({ id: "client-b", telefone: "11999999999", items: [{ qty: 1, delivered: false }] });
    expect(current.data.rounds[0]?.clients[1]).not.toHaveProperty("cpf");
  });
  it("cria produtos ausentes, atualiza preços na rodada e vincula itens e contatos por nome sem duplicar reenvios", async () => {
    const repo = repository();
    const withProducts = {
      round_id: "round-a",
      products: [
        { name: "Produto A", price: 32.5 },
        { id: "ext-prod-b", name: "Retatrutida 60mg", price: 260.456 },
      ],
      clients: [
        {
          name: "Ana",
          telefone: "(11) 98888-7777",
          items: [
            { productName: "Produto A", qty: 3, type: "L" as const },
            { productId: "ext-prod-b", qty: 2, type: "M" as const },
          ],
        },
        {
          name: "Carla",
          telefone: "(21) 97777-6666",
          items: [{ productName: "Retatrutida 60mg", qty: 1, type: "L" as const }],
        },
      ],
      contacts: [
        { client_name: "Ana", nome_completo: "Ana Souza", cpf: "52998224725", rua: "Rua A", numero: "10", cidade: "São Paulo", estado: "SP", cep: "01001000" },
        { client_name: "Carla", nome_completo: "Carla Lima", cpf: "11144477735", rua: "Rua B", numero: "20", cidade: "Rio de Janeiro", estado: "RJ", cep: "20010000" },
      ],
    };
    const first = await handleSyncRateio(request("POST", withProducts), { secret: fixtureToken, repository: async () => repo });
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ ok: true, round_id: "round-a", products_synced: 2, clients_synced: 2, contacts_synced: 2 });
    const afterFirst = (await repo.read()).data.rounds[0];
    expect(afterFirst?.products).toEqual([
      { id: "product-a", name: "Produto A", price: 32.5 },
      { id: "ext-prod-b", name: "Retatrutida 60mg", price: 260.46 },
    ]);
    const ana = afterFirst?.clients.find((c) => c.name === "Ana");
    const carla = afterFirst?.clients.find((c) => c.name === "Carla");
    expect(ana).toMatchObject({ id: "client-a", frete: 40, telefone: "(11) 98888-7777" });
    expect(ana?.items).toEqual([
      { id: "item-a", productId: "product-a", qty: 3, type: "L", delivered: true },
      expect.objectContaining({ productId: "ext-prod-b", qty: 2, type: "M", delivered: false }),
    ]);
    expect(carla?.items).toEqual([expect.objectContaining({ productId: "ext-prod-b", qty: 1, type: "L", delivered: false })]);
    expect(repo.commit).toHaveBeenLastCalledWith(
      expect.any(Object),
      [
        expect.objectContaining({ client_id: "client-a", nome_completo: "Ana Souza", cpf: "52998224725" }),
        expect.objectContaining({ client_id: carla?.id, nome_completo: "Carla Lima", cpf: "11144477735" }),
      ],
      "2026-12-01T00:00:00Z",
    );

    const second = await handleSyncRateio(request("POST", withProducts), { secret: fixtureToken, repository: async () => repo });
    expect(second.status).toBe(200);
    const afterSecond = (await repo.read()).data.rounds[0];
    expect(afterSecond?.products).toHaveLength(2);
    expect(afterSecond?.clients).toHaveLength(2);
    expect(afterSecond?.clients.find((c) => c.id === "client-a")?.items).toHaveLength(2);
    expect(afterSecond?.clients.find((c) => c.id === carla?.id)?.items).toHaveLength(1);
  });
  it("preserva telefone existente quando reenvio envia telefone vazio", () => {
    const seeded: Data = {
      rounds: [{
        id: "round-a",
        name: "Compra A",
        products: [{ id: "product-a", name: "Produto A", price: 25 }],
        clients: [{ id: "client-a", name: "Ana", telefone: "(11) 99999-0000", items: [], imposto: null, frete: null, outras: null, adicional: null, adicionalNota: "" }],
      }],
    };
    const parsed = syncPayloadSchema.parse({
      round_id: "round-a",
      clients: [{ name: "Ana", telefone: "", items: [{ productName: "Produto A", qty: 1, type: "L" }] }],
      contacts: [],
    });
    const batch = prepareSyncBatch(seeded, parsed);
    expect(batch.data.rounds[0]?.clients[0]?.telefone).toBe("(11) 99999-0000");
  });
  it("reenvios não duplicam nem apagam clientes, entregas, frete ou outras rodadas", () => {
    const parsed = syncPayloadSchema.parse(payload);
    const next = prepareSync(data, parsed);
    expect(prepareSync(next, parsed)).toEqual(next);
    expect(next.rounds[0]?.clients[0]).toMatchObject({ frete: 40, items: [{ qty: 2, delivered: true }] });
    expect(next.rounds[1]).toEqual(data.rounds[1]);
    expect(next.importedRounds).toEqual(["preserved"]);
    const partial = syncPayloadSchema.parse({ ...payload, clients: [payload.clients[1]], contacts: payload.contacts });
    expect(prepareSync(next, partial).rounds[0]?.clients).toHaveLength(2);
  });
  it("recusa rodada inexistente sem gravar", async () => {
    const repo = repository();
    const result = await handleSyncRateio(request("POST", { ...payload, round_id: "missing" }), { secret: fixtureToken, repository: async () => repo });
    expect(result.status).toBe(404);
    expect(repo.commit).not.toHaveBeenCalled();
  });
  it("recusa quantidades inválidas, contatos externos e IDs duplicados", async () => {
    for (const body of [
      { ...payload, contacts: [{ client_id: "outsider", cpf: "x" }] },
      { ...payload, clients: [payload.clients[0], payload.clients[0]] },
      { ...payload, clients: [{ id: "bad", name: "Bad", items: [{ id: "bad-item", productId: "product-a", qty: 0, type: "L" }] }] },
    ]) {
      const repo = repository();
      const result = await handleSyncRateio(request("POST", body), { secret: fixtureToken, repository: async () => repo });
      expect(result.status).toBe(400);
      expect(repo.commit).not.toHaveBeenCalled();
    }
  });
  it("recusa produtos ausentes e clientes de outra compra", () => {
    const parsed = syncPayloadSchema.parse(payload);
    expect(() => prepareSync({ rounds: data.rounds.map((r) => ({ ...r, products: [] })) }, parsed)).toThrow("Produto não cadastrado");
    const other = data.rounds[1];
    const first = data.rounds[0];
    if (!other || !first) throw new Error("Fixture missing");
    expect(() => prepareSync({ rounds: [first, { ...other, clients: first.clients }] }, parsed)).toThrow("outra rodada");
  });
  it("conflito de versão retorna 409, sem anunciar sucesso", async () => {
    const repo = repository();
    repo.commit.mockRejectedValueOnce(new SyncError(409, "Conflito de sincronização."));
    const result = await handleSyncRateio(request("POST", payload), { secret: fixtureToken, repository: async () => repo });
    expect(result.status).toBe(409);
    expect(await result.json()).toEqual({ error: "Conflito de sincronização." });
  });
});