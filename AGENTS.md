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
- The organizer panel at / uses individual credentials in organizer_access (main for admin, member: for team accounts) and an encrypted server session. Only admin manages accounts. The server records the authenticated editor and time for each order change. Keep history out of public routes and exports. app_state and client_contacts are reachable only through session-gated server functions, while token-scoped client RPCs remain public.
- Store the organizer password as salted SHA-256 (salt:hex) verified with timingSafeEqual and expose only a direct login gate; this matches the sister project's admin-access pattern and avoids Worker CPU/iteration limits and first-access setup locks.
- Keep organizer cookies Secure, HttpOnly, SameSite=None and partitioned with server-function CSRF protection enabled; this supports embedded preview without removing request protection.
- Generate selected-client PDFs from a dedicated browser-side data projection, never from screenshots or server uploads, to keep exports private and independent of the editable card layout.
- Create manual rounds through the shared newRound factory so round initialization is consistent and independent of existing rounds.
- Keep organizer client filtering in a browser-safe search helper that normalizes phone and CPF digits, so formatted and unformatted queries behave consistently without extra data requests.
- Client-link share images use a dedicated 1200×630 CDN logo rendition in leaf-route metadata with an absolute published-origin URL so messaging crawlers can fetch a small image without reading private client data.

- Inventory, movements, release counts, and request identifiers are stored in the private app_state row. All inventory operations use the same conditional update as orders and must be applied only by authenticated server functions. Preserve server-side inventory during panel saves and never expose it through public customer routes. Release quantities are individual units. Items with stock release history are marked delivered only when fully released, including reversals and earlier releases. Manual delivery remains available for items without release history. Reversals require a reason.
