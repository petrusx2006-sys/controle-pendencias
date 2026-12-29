import { z } from "zod";
import { passwordChangeSchema } from "./account";
import { createServerFn } from "@tanstack/react-start";
import { CONTACT_FIELDS, type Contact, type Data } from "./store";

export function validateOrganizerContacts(data: { contacts: Contact[] }) {
  if (
    !data ||
    typeof data !== "object" ||
    !Array.isArray(data.contacts) ||
    data.contacts.length > 2000
  ) {
    throw new Error("Dados de contatos inválidos.");
  }
  for (const c of data.contacts) {
    if (
      !c ||
      typeof c !== "object" ||
      typeof c.client_id !== "string" ||
      !c.client_id.trim() ||
      c.client_id.length > 100
    ) {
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

export const getOrganizerAccess = createServerFn({ method: "GET" }).handler(async () => {
  const { activeOrganizer } = await import("./organizer.server");
  return { authenticated: Boolean(await activeOrganizer()) };
});

export const loginOrganizer = createServerFn({ method: "POST" })
  .validator(z.object({ password: z.string().min(1).max(128) }))
  .handler(async ({ data }) => {
    const { signIn } = await import("./organizer.server");
    return signIn(data.password);
  });

export const changeOrganizerPassword = createServerFn({ method: "POST" })
  .validator(passwordChangeSchema)
  .handler(async ({ data }) => {
    const { updatePassword } = await import("./organizer.server");
    return updatePassword(data);
  });

const linkInput = z.object({ clientId: z.string().trim().min(1).max(100) });
export const getPersonalLink = createServerFn({ method: "POST" })
  .validator(linkInput)
  .handler(async ({ data }) => {
    const { issueClientLink } = await import("./organizer.server");
    return issueClientLink(data.clientId);
  });

export const revokePersonalLink = createServerFn({ method: "POST" })
  .validator(linkInput)
  .handler(async ({ data }) => {
    const { revokeClientLink } = await import("./organizer.server");
    return revokeClientLink(data.clientId);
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
  .inputValidator((data: { data: Data; removed?: string[] }) => {
    if (
      !data ||
      typeof data !== "object" ||
      !data.data ||
      !Array.isArray(data.data.rounds) ||
      data.data.rounds.length > 100
    ) {
      throw new Error("Dados de pedidos inválidos.");
    }
    return data;
  })
  .handler(async ({ data }) => {
    const { requireOrganizer, writeOrganizerState } = await import("./organizer.server");
    await requireOrganizer();
    await writeOrganizerState(data.data, data.removed ?? []);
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

export function validateClientDeletion(data: { clientId: string }) {
  if (
    !data ||
    typeof data.clientId !== "string" ||
    !data.clientId.trim() ||
    data.clientId.length > 100
  ) {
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
