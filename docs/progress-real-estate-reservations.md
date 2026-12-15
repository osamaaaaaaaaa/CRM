# Real estate: reservations, brokers and site visits

Branch `feat/real-estate-reservations` off `feat/whatsapp` (0fde8e5).

## What shipped

- `supabase/migrations/20261216013000_real_estate_reservations_brokers_visits.sql`
  - `public.brokers` with commission as a percentage or a fixed amount, RLS on the invoices pattern.
  - `public.unit_holds` with a partial unique index on the unit while the hold is active, so two
    salespeople cannot hold the same unit. Expiry is swept on screen load and again inside
    `create_unit_hold`, because this project has no cron.
  - `public.unit_visits`, which mirrors a `meeting` activity so a visit lands on the lead timeline
    and in the activities list without the lead screen knowing about a second table.
  - `deals.unit_id`, `deals.broker_id` and the commission columns; a percentage recomputes from the
    deal amount on every write.
  - Unit status follows the deal: won sets متعاقد, a lost or reopened deal puts it back to متاح,
    guarded so a second won deal on the same unit keeps it contracted.
  - `public.real_estate_attach_unit_fks()` for the three foreign keys into `public.units`, idempotent
    because the units slice landed after this file was written.
- Screens: `/reservations`, `/brokers`, `/visits`, with nav entries and Arabic copy in `ar.ts`.

## Decisions

1. Applied through the dashboard SQL editor, not the CLI: there is no Docker here, so `supabase db
   reset` and pgTAP cannot run locally. The file is the source of truth and the migration was run as
   one script through the editor's Monaco model (the editor's own fill truncates a long paste).
2. The four unit status labels live in `private.real_estate_status`, one row per status, so a naming
   mismatch with the units slice is an UPDATE and not a code change.
3. Expiry is honest: the screen says the sweep runs when the page opens, because there is no
   background job in this project. A hold that ran out never blocks a new one.
4. Broker commission is integer piastres like every other money column.
