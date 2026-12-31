import { applyHistory, changeSet, withoutHistory, type HistoryUpdate } from "./order-history";
import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  getOrganizerContacts,
  getOrganizerState,
  deleteOrganizerClientData,
  saveOrganizerContacts,
  saveOrganizerState,
} from "./organizer.functions";
import {
  EMPTY_CONTACT_KEY,
  contactKey,
  mergeContacts,
  seed,
  splitContacts,
  type Data,
} from "./store";

export type SyncStatus = "loading" | "saving" | "saved" | "error" | "forbidden" | "conflict";

const SAVE_DELAY = 700;
const POLL_MS = 20000;

function isUnauthorizedError(error: unknown) {
  return error instanceof Error && error.message.includes("Acesso restrito");
}

// Pedidos ficam numa linha única na nuvem; CPF/endereço numa tabela por cliente,
// que também recebe o que os clientes enviam pelo link geral.
export function useCloudData(options?: { username?: string; onUnauthorized?: () => void }) {
  const fetchState = useServerFn(getOrganizerState);
  const persistState = useServerFn(saveOrganizerState);
  const fetchContacts = useServerFn(getOrganizerContacts);
  const persistContacts = useServerFn(saveOrganizerContacts);
  const cleanupClient = useServerFn(deleteOrganizerClientData);
  const fetchStateRef = useRef(fetchState);
  const persistStateRef = useRef(persistState);
  const fetchContactsRef = useRef(fetchContacts);
  const persistContactsRef = useRef(persistContacts);
  const cleanupClientRef = useRef(cleanupClient);
  const onUnauthorizedRef = useRef(options?.onUnauthorized);
  fetchStateRef.current = fetchState;
  persistStateRef.current = persistState;
  fetchContactsRef.current = fetchContacts;
  persistContactsRef.current = persistContacts;
  cleanupClientRef.current = cleanupClient;
  onUnauthorizedRef.current = options?.onUnauthorized;

  const [data, setDataState] = useState<Data | null>(null);
  const [status, setStatus] = useState<SyncStatus>("loading");
  const latest = useRef<Data | null>(null);
  const savedBlob = useRef<string | null>(null);
  const contactVersions = useRef(new Map<string, string>());
  const savedContacts = useRef<Record<string, string>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = useRef(false);
  const saving = useRef(false);
  const pendingDeletions = useRef(new Set<string>());

  const username = options?.username ?? "";
  const conflict = useRef(false);
  const flush = useCallback(async () => {
    const d = latest.current;
    if (!d || saving.current || conflict.current) return;
    const deletions = [...pendingDeletions.current].filter(
      (id) => !d.rounds.some((round) => round.clients.some((client) => client.id === id)),
    );
    saving.current = true;
    dirty.current = false;
    let failed = false;
    setStatus("saving");
    try {
      const { blob, contacts } = splitContacts(d);
      let baseline = savedBlob.current ? (JSON.parse(savedBlob.current) as Data) : null;
      const changes = changeSet(baseline, blob, deletions);
      // Aplicar apenas o histórico confirmado, sem substituir novas teclas digitadas durante a gravação.
      function confirm(updates: HistoryUpdate[]) {
        if (!baseline || !latest.current) return;
        baseline = applyHistory(baseline, updates);
        savedBlob.current = JSON.stringify(baseline);
        if (updates.length) {
          latest.current = applyHistory(latest.current, updates);
          setDataState(latest.current);
        }
      }
      if (changes.settings || changes.edits.length) {
        const edited = new Set(changes.edits.map((edit) => edit.id));
        const payload = {
          ...blob,
          rounds: blob.rounds.map((round) => ({
            ...round,
            clients: round.clients.filter((c) => edited.has(c.id)).map(withoutHistory),
          })),
        };
        const result = await persistStateRef.current({
          data: { data: payload, removed: deletions, changes, username },
        });
        if (result.conflict) {
          conflict.current = true;
          throw new Error("A ficha mudou.");
        }
        baseline = blob;
        confirm(result.updates ?? []);
      }
      const changed = contacts.filter(
        (c) => (savedContacts.current[c.client_id] ?? EMPTY_CONTACT_KEY) !== contactKey(c),
      );
      for (const contact of changed) {
        const result = await persistContactsRef.current({
          data: {
            contact,
            version: contactVersions.current.get(contact.client_id) ?? null,
            username,
          },
        });
        if (result.conflict) {
          conflict.current = true;
          throw new Error("O contato mudou.");
        }
        contactVersions.current.set(contact.client_id, result.version);
        savedContacts.current[contact.client_id] = contactKey(contact);
        // Uma alteração de contato não confirma uma edição alheia dos itens do pedido.
        const client = baseline?.rounds
          .flatMap((r) => r.clients)
          .find((c) => c.id === contact.client_id);
        const event = result.update.history[0];
        if (client && event)
          confirm([{ id: client.id, history: [event, ...(client.history ?? [])] }]);
      }
      for (const clientId of deletions) {
        await cleanupClientRef.current({ data: { clientId } });
        pendingDeletions.current.delete(clientId);
        delete savedContacts.current[clientId];
      }
      setStatus(dirty.current ? "saving" : "saved");
    } catch (e) {
      console.error(e);
      dirty.current = true;
      failed = true;
      if (conflict.current) {
        setStatus("conflict");
      } else if (isUnauthorizedError(e)) {
        setStatus("forbidden");
        onUnauthorizedRef.current?.();
      } else {
        setStatus("error");
      }
    } finally {
      saving.current = false;
      if (dirty.current && !failed) schedule();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [username]);

  const schedule = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_DELAY);
  }, [flush]);

  const setData = useCallback(
    (d: Data) => {
      latest.current = d;
      dirty.current = true;
      setDataState(d);
      if (!conflict.current) {
        setStatus("saving");
        schedule();
      }
    },
    [schedule],
  );

  const deleteClient = useCallback(
    (roundId: string, clientId: string) => {
      const current = latest.current;
      if (!current) return;
      const next = {
        ...current,
        rounds: current.rounds.map((round) =>
          round.id === roundId
            ? { ...round, clients: round.clients.filter((client) => client.id !== clientId) }
            : round,
        ),
      };
      if (!next.rounds.some((round) => round.clients.some((client) => client.id === clientId))) {
        pendingDeletions.current.add(clientId);
      }
      setData(next);
    },
    [setData],
  );

  const refreshOrders = useCallback(async () => {
    if (!latest.current || dirty.current || saving.current) return;
    try {
      const before = latest.current;
      const state = await fetchStateRef.current();
      const rows = await fetchContactsRef.current();
      if (!state || !rows || dirty.current || saving.current || before !== latest.current) return;
      const blob = JSON.stringify(state);
      if (
        blob === savedBlob.current &&
        !rows.some(
          (r) =>
            savedContacts.current[r.client_id] !== contactKey(r) ||
            contactVersions.current.get(r.client_id) !== r.updated_at,
        )
      )
        return;
      for (const r of rows) {
        savedContacts.current[r.client_id] = contactKey(r);
        if (r.updated_at) contactVersions.current.set(r.client_id, r.updated_at);
      }
      savedBlob.current = blob;
      const merged = mergeContacts(state, rows);
      latest.current = merged;
      setDataState(merged);
    } catch (e) {
      if (isUnauthorizedError(e)) {
        setStatus("forbidden");
        onUnauthorizedRef.current?.();
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const savedState = await fetchStateRef.current();
        const rows = await fetchContactsRef.current();
        if (cancelled) return;
        for (const id of savedState?.pendingClientCleanup ?? []) pendingDeletions.current.add(id);
        for (const r of rows) {
          savedContacts.current[r.client_id] = contactKey(r);
          if (r.updated_at) contactVersions.current.set(r.client_id, r.updated_at);
        }
        let base: Data;
        const first = !savedState;
        if (savedState) {
          base = savedState;
        } else {
          // Um novo banco começa vazio, sem recuperar dados de outro aplicativo.
          base = seed();
        }
        const merged = mergeContacts(base, rows);
        latest.current = merged;
        if (!first) savedBlob.current = JSON.stringify(splitContacts(merged).blob);
        setDataState(merged);
        if (first || pendingDeletions.current.size) {
          dirty.current = true;
          await flush();
        } else setStatus("saved");
      } catch (e) {
        if (cancelled) return;
        console.error(e);
        if (isUnauthorizedError(e)) {
          setStatus("forbidden");
          onUnauthorizedRef.current?.();
        } else {
          setStatus("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [flush]);

  useEffect(() => {
    const id = setInterval(() => void refreshOrders(), POLL_MS);
    const onFocus = () => void refreshOrders();
    const onUnload = (e: BeforeUnloadEvent) => {
      if (dirty.current || saving.current) e.preventDefault();
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("receiptsChanged", onFocus);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      clearInterval(id);
      if (timer.current) clearTimeout(timer.current);
      window.removeEventListener("receiptsChanged", onFocus);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [refreshOrders]);

  return { data, setData, deleteClient, status, retry: flush };
}
