<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- App data lives in Lovable Cloud: orders/prices as one admin-only JSON row (app_state) synced by src/lib/cloud-store.ts, CPF/address per client in client_contacts; keeps order data simple while the public form can write only contact fields.
- Client forms live at /cadastro/$token: each client card gets a secret random token (client_links) and the page reaches data only through token-scoped SECURITY DEFINER RPCs (client_by_token, submit_contact_by_token), so a client sees only their own order and data; the old shared list RPCs are revoked.
- The organizer panel at / uses a shared password and an encrypted server session; app_state, client_contacts, and client_extra_requests are reachable only through session-gated server functions, while token-scoped client RPCs remain public.
- Store the organizer password as salted SHA-256 (salt:hex) verified with timingSafeEqual and expose only a direct login gate; this matches the sister project's admin-access pattern and avoids Worker CPU/iteration limits and first-access setup locks.
- Keep organizer cookies Secure, HttpOnly, SameSite=None and partitioned with server-function CSRF protection enabled; this supports embedded preview without removing request protection.
- Keep per-round PDF transcriptions in dedicated data modules and apply imports once with persisted markers; preserve all saved rounds and respect subsequent deletion or edits.
- Generate selected-client PDFs from a dedicated browser-side data projection, never from screenshots or server uploads, to keep exports private and independent of the editable card layout.
- Create manual rounds through the shared newRound factory so round initialization is consistent and independent of existing rounds.
- Keep organizer client filtering in a browser-safe search helper that normalizes phone and CPF digits, so formatted and unformatted queries behave consistently without extra data requests.
- Document imports into existing rounds are applied directly to Cloud with a persisted import marker; retain a dedicated transcription module for validation, never replay imports on page load.
- Client-link share images use a dedicated 1200×630 CDN logo rendition in leaf-route metadata with an absolute published-origin URL so messaging crawlers can fetch a small image without reading private client data.
- The external sync API verifies SYNC_SECRET before dynamically loading the admin client; products, clients, and items merge by stable ID or normalized name/product+type without deleting local data, and a service-role-only transaction checks the state version and commits orders plus contacts atomically.
- Store per-client shipping alternatives in the app_state client JSON and keep the legacy single-freight field as the no-options fallback; the WhatsApp charge projection numbers alternatives and excludes tax and L/M labels without changing internal order totals.
