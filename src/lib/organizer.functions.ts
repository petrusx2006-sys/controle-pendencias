import { createServerFn } from "@tanstack/react-start";
import { CONTACT_FIELDS, type Contact, type Data } from "./store";

export function validateOrganizerContacts(data: { contacts: Contact[] }) {
  if (!data || typeof data !== "object" || !Array.isArray(data.contacts) || data.contacts.length > 2000) {
    throw new Error("Dados de contatos inválidos.");
  }
  for (const c of data.contacts) {
    if (!c || typeof c !== "object" || typeof c.client_id !== "string" || !c.client_id.trim() || c.client_id.length > 100) {
      throw new Error("Identificador de cliente inválido.");
    }
    for (const field of CONTACT_FIELDS) {
      const value = c[field];
      if (typeof value !== "string" || value.length > 200) {
        throw new Error("Campo de contato inválido.");
      }
    }
  }
  return data;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validateExtraRequestId(data: { id: string }) {
  if (!data || typeof data !== "object" || typeof data.id !== "string" || !UUID_RE.test(data.id)) {
    throw new Error("Pedido extra inválido.");
  }
  return data;
}

export const getOrganizerAccess = createServerFn({ method: "GET" }).handler(async () => {
  const { getOrganizerSession } = await import("./organizer.server");
  const session = await getOrganizerSession();
  return { authenticated: Boolean(session.data.organizer) };
});

export const loginOrganizer = createServerFn({ method: "POST" })
  .inputValidator((data: { password: string }) => data)
  .handler(async ({ data }) => {
    const { getOrganizerSession, readPasswordHash } = await import("./organizer.server");
    const { verifyPassword } = await import("./password");
    const passwordHash = await readPasswordHash();
    if (!passwordHash || !verifyPassword(data.password, passwordHash)) {
      return { ok: false as const };
    }
    const session = await getOrganizerSession();
    await session.update({ organizer: true });
    return { ok: true as const };
  });

export const logoutOrganizer = createServerFn({ method: "POST" }).handler(async () => {
  const { getOrganizerSession } = await import("./organizer.server");
  const session = await getOrganizerSession();
  await session.clear();
  return { ok: true as const };
});

export const getOrganizerState = createServerFn({ method: "GET" }).handler(async () => {
  const { readOrganizerState, requireOrganizer } = await import("./organizer.server");
  await requireOrganizer();
  return readOrganizerState();
});

export const saveOrganizerState = createServerFn({ method: "POST" })
  .inputValidator((data: { data: Data }) => {
    if (!data || typeof data !== "object" || !data.data || !Array.isArray(data.data.rounds) || data.data.rounds.length > 100) {
      throw new Error("Dados de pedidos inválidos.");
    }
    return data;
  })
  .handler(async ({ data }) => {
    const { requireOrganizer, writeOrganizerState } = await import("./organizer.server");
    await requireOrganizer();
    await writeOrganizerState(data.data);
    return { ok: true as const };
  });

export const getOrganizerContacts = createServerFn({ method: "GET" }).handler(async () => {
  const { readOrganizerContacts, requireOrganizer } = await import("./organizer.server");
  await requireOrganizer();
  return readOrganizerContacts();
});

export const saveOrganizerContacts = createServerFn({ method: "POST" })
  .inputValidator(validateOrganizerContacts)
  .handler(async ({ data }) => {
    const { requireOrganizer, writeOrganizerContacts } = await import("./organizer.server");
    await requireOrganizer();
    await writeOrganizerContacts(data.contacts);
    return { ok: true as const };
  });

export const getOrganizerExtraRequests = createServerFn({ method: "GET" }).handler(async () => {
  const { readOrganizerExtraRequests, requireOrganizer } = await import("./organizer.server");
  await requireOrganizer();
  return readOrganizerExtraRequests();
});

export const deleteOrganizerExtraRequest = createServerFn({ method: "POST" })
  .inputValidator(validateExtraRequestId)
  .handler(async ({ data }) => {
    const { deleteOrganizerExtraRequest: removeRequest, requireOrganizer } = await import("./organizer.server");
    await requireOrganizer();
    await removeRequest(data.id);
    return { ok: true as const };
  });

export function validateClientDeletion(data: { clientId: string }) {
  if (!data || typeof data.clientId !== "string" || !data.clientId.trim() || data.clientId.length > 100) {
    throw new Error("Identificador de cliente inválido.");
  }
  return data;
}

export const deleteOrganizerClientData = createServerFn({ method: "POST" })
  .inputValidator(validateClientDeletion)
  .handler(async ({ data }) => {
    const { requireOrganizer, cleanupOrganizerClient } = await import("./organizer.server");
    await requireOrganizer();
    await cleanupOrganizerClient(data.clientId);
    return { ok: true as const };
  });

