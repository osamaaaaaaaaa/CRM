# Per-tenant integrations

Six connections, each belonging to the subscribing company: WhatsApp Cloud API, Paymob,
Fawry, the Egyptian Tax Authority e-invoice, Daftra and Qeed. This folder is the browser
half. The server half is `supabase/functions/integrations/`, and the schema is
`supabase/migrations/20261217110000_tenant_integrations.sql`.

## Where a key lives

| Table                                                    | Who can read it                                                                | Who writes it          |
| -------------------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------- |
| `tenant_integrations`                                    | every member of the tenant (state + non-secret config + a masked hint per key) | the edge function only |
| `tenant_integration_secrets`                             | the edge function only (no grant and no policy for `anon` or `authenticated`)  | the edge function only |
| `integration_events`                                     | the tenant's owner and admin                                                   | the edge function only |
| `whatsapp_messages`, `payment_requests`, `eta_documents` | every member of the tenant                                                     | the edge function only |

A key is posted once and never read back. The screen shows `…a1b2`, which the function
writes from the last four characters of what was saved. Replacing a key is one field and a
save; the blank field on every other key means "keep what is stored", so a save cannot
erase a key by omission.

RLS scopes every read to `private.active_tenant_id()`, so one tenant cannot reach another
tenant's row even with the row id. The platform owner sees `connected` or not through
`public.platform_integration_states()`, which returns the provider and the state and no
config, hint or key.

## Deploying the function

```
supabase functions deploy integrations --no-verify-jwt
```

`--no-verify-jwt` is required because the provider callbacks arrive with no Supabase
session. Every user action is still authenticated inside the function: the bearer token is
checked against `/auth/v1/user`, and the tenant and role are read from `memberships`, never
from the request body. The function needs no environment variables of its own;
`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are provided by the
platform.

Webhook addresses to paste into each provider's dashboard:

```
https://<project>.supabase.co/functions/v1/integrations?webhook=whatsapp
https://<project>.supabase.co/functions/v1/integrations?webhook=paymob
https://<project>.supabase.co/functions/v1/integrations?webhook=fawry
```

## What each one needs to go live

- **WhatsApp** — an approved WhatsApp Business account and a phone number id, plus a
  permanent token from a System User. The 24-hour customer-service window is real: a free
  text message is only allowed within 24 hours of the customer's last message, after which
  Meta requires an approved template. The function maps Meta's error codes to that
  explanation instead of showing a raw failure.
- **Paymob** — an account enabled for collection, the integration id and the iframe id.
  The link is created through the Accept API (auth token → order → payment key → iframe).
  The callback is verified with the HMAC secret over the documented field order.
- **Fawry** — a merchant account with a merchant code and a secure key. The charge is
  signed with SHA-256 over the documented field order; the notification v2 signature is
  checked the same way. That signature recipe comes from Fawry's published OpenAPI
  description, not from a live merchant account, so the first real notification is what
  confirms it.
- **ETA e-invoice** — a client id, a client secret and the company's tax registration
  number. The function builds the invoice document (version 1.0) from the stored invoice
  and its lines, submits it to `/api/v1.0/documentsubmissions/`, and stores the UUID, the
  long id, the QR and the authority's own validation errors. **The authority only accepts a
  document signed with the company's e-seal certificate, and this function does not hold a
  certificate.** Until the company has a signing route, submissions are rejected and the
  rejection is what the screen shows. That is a real gap, not a configuration step.
- **Daftra** — an API key from Settings → API with access to `clients` and `invoice`. The
  field mapping follows their published documentation.
- **Qeed** — no public API documentation was found. The row takes a base URL, an API key
  and the three paths, and pushes the same three shapes; the mapping is unverified until
  their docs name it. The existing accounting export stays the reliable path meanwhile.

## The two edits outside this folder

1. `src/App.tsx` — the import of `IntegrationsPage` and the route
   `<Route path="/settings/integrations" element={guard(<IntegrationsPage tenantRole={tenantRole} />)} />`.
2. `src/components/layout/AppShell.tsx` — the import of `arIntegrations` and
   `IntegrationsIcon`, and the nav item `{ to: '/settings/integrations', label: arIntegrations.navLabel, icon: IntegrationsIcon, count: null, module: null }`
   in the admin group, right after `/settings/distribution`.

## Copy

The Arabic strings live in `strings.ts` in this folder instead of `src/i18n/ar.ts`, because
another agent was editing `ar.ts` in the same tree at the same time and two appends to one
object collide. Moving the object into `ar.ts` under the key `integrations` is a one-file
change with no code edits.
