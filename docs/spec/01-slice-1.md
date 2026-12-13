# 01. Slice 1: tenancy, invite, leads

This is the order packet. It is the whole of what gets built in this slice, and the only thing the agent is allowed to build.

## What this slice proves

That the foundation holds: a company can be created, a second person can be added to it, a lead can be recorded, and one company can never see another company's lead. Every later screen copies the pattern this slice establishes. If it is built badly, every screen after it is built on sand.

## Scope

In:

1. Scaffold the repository with the stack in `AGENTS.md`, all scripts, lint, tests and CI.
2. Tenancy migration: `tenants`, `memberships`, the custom access token hook, the helper functions, the two RPCs. SQL is in `00-architecture.md` sections 3.3 to 3.8, verbatim.
3. Leads migration: `leads` table, grants, four policies, indexes, triggers, per `00-architecture.md` section 3.7.
4. `supabase/tests/leads_rls_test.sql` with the seven assertions in `00-architecture.md` section 3.10.
5. Four screens: sign in, create company, leads list with a create dialog, team list with an invite dialog.
6. One Playwright flow: sign in, create a lead, see it in the list.

Out (do not build, do not scaffold, do not leave a TODO for):

- Pipeline stages, deals, kanban, drag and drop.
- Contacts, companies, activities, tasks, reminders, calendar.
- WhatsApp, email, telephony, campaigns.
- Quotes, invoices, products, payments, ETA e-invoicing.
- Tickets, field visits, reports, AI, automation, custom fields.
- Subscription billing, admin console, audit log.
- File upload, avatars, dark mode, language switcher, password reset, email sending.
- Soft delete, pagination beyond 50 rows, search, sorting UI.

## Acceptance criteria

Each one is checked by running something or looking at something. No "done" without the evidence.

- [ ] `npm ci && npm run verify` passes from a clean clone.
- [ ] `npm run db:reset` builds the database from migrations and seed with no manual step.
- [ ] `npm run db:test` reports 7 of 7 passing, and assertion 7 (removed member) is among them.
- [ ] Sign up with a new email, land on create-company, create one, land on the empty leads list.
- [ ] Empty leads list shows exactly: `مفيش ليدز لسه. أول ليد يتضاف هيظهر هنا.` with an `إضافة ليد` button.
- [ ] Create a lead; it appears in the list without a page reload.
- [ ] Invite the second seeded user from `/team`; after they sign in, they see the same lead.
- [ ] Signing in as the second tenant's user shows only that tenant's leads.
- [ ] Opening another tenant's lead id in the URL shows the no-permission state, not an empty table and not a crash: `مش مسموحلك تشوف الصفحة دي.`
- [ ] `<html dir="rtl" lang="ar">`; no `ml-`, `mr-`, `pl-`, `pr-`, `left`, `right` in new components.
- [ ] `rg '[\u0600-\u06FF]' src --glob '!i18n/**'` returns nothing.
- [ ] `rg 'service_role|sb_secret|SUPABASE_SECRET' src dist` returns nothing.
- [ ] Every screen checked at 390px and 1280px with loading, empty, error and no-permission states.
- [ ] `docs/progress.md` updated: slice row, decisions, files touched.

## Arabic copy to use exactly

| Where | String |
| --- | --- |
| Sign in title | `تسجيل الدخول` |
| Email label | `الإيميل` |
| Password label | `كلمة السر` |
| Create company title | `اعمل شركتك على النظام` |
| Company name label | `اسم الشركة` |
| Create button | `إنشاء` |
| Leads empty state | `مفيش ليدز لسه. أول ليد يتضاف هيظهر هنا.` |
| Add lead button | `إضافة ليد` |
| Lead name label | `الاسم` |
| Lead phone label | `الموبايل` |
| Save button | `حفظ` |
| Cancel button | `إلغاء` |
| Team empty state | `مفيش حد غيرك في الشركة. ابعت دعوة لأول واحد في الفريق.` |
| Invite button | `دعوة عضو` |
| No permission | `مش مسموحلك تشوف الصفحة دي.` |
| Not permitted (42501) | `مش مسموحلك تعمل ده.` |
| Duplicate (23505) | `فيه حاجة مكررة بالفعل.` |
| No such account (`user_not_found`) | `مفيش حساب مسجل بالإيميل ده. اطلب منه يعمل حساب الأول.` |
| Already in a company (`already_in_tenant`) | `الحساب ده عضو في شركة تانية بالفعل.` |
| Session expired (28000) | `لازم تسجل دخول تاني.` |
| Generic load error | `حصلت مشكلة في التحميل. جرّب تاني.` |

## Evidence to bring back

Bring all six. A summary is not evidence.

1. Full output of `npm run verify`, last 30 lines.
2. Output of `npm run db:test`, showing the seven assertion names.
3. Screenshots: `/leads` empty at 390px and at 1280px, create-lead dialog open, `/team` with two members.
4. `git diff --stat` for the whole slice.
5. Browser console: no errors, no React warnings, on each of the four screens.
6. The first line of `src/types/database.ts`, proving it was generated and not written by hand.

## The prompt

Paste this as one message. Stage 0 stops on purpose: do not let the agent roll into stage 1 in the same run.

```text
You are starting a new repository. Read AGENTS.md and docs/spec/00-architecture.md in full before you touch anything. Then do STAGE 0 only, and stop.

STAGE 0: scaffold

1. Create a Vite project: React + TypeScript with strict mode.
2. Add: @tanstack/react-query, react-router-dom, tailwindcss, react-hook-form, zod, vitest, @testing-library/react, @testing-library/user-event, jsdom, @playwright/test, eslint, prettier, supabase (dev dependency).
3. Add these npm scripts with exactly these names: dev, build, typecheck ("tsc --noEmit"), lint, test ("vitest run"), test:e2e ("playwright test"), db:reset ("supabase db reset"), db:test ("supabase test db"), db:new ("supabase migration new"), db:types ("supabase gen types typescript --schema public > src/types/database.ts"), verify ("npm run typecheck && npm run lint && npm run test && npm run db:test && npm run build").
4. Configure Tailwind. Self-host the Arabic font IBM Plex Sans Arabic. Set <html dir="rtl" lang="ar"> in index.html.
5. Create src/i18n/ar.ts exporting a typed object of strings. Nothing in this stage needs more than the strings for an empty app shell.
6. Run `npx supabase init`, then `npx supabase start`. Keep supabase/config.toml. Add the [auth.hook.custom_access_token] block from 00-architecture.md section 3.5 and set jwt_expiry to 3600.
7. Create .github/workflows/ci.yml: on push and pull_request, Node 20, `npm ci`, `npx supabase start`, `npm run verify`.
8. Create .env.example with VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY and nothing else. Do not create or commit .env.
9. Run `npm run verify` and fix everything until it passes.
10. Write the STAGE 0 row in docs/progress.md.
11. Stop and report: the verify output, the file list, and every place you deviated from this packet.

Do not create any table, any screen beyond an empty shell, or any migration in stage 0. Do not start stage 1.

STAGE 1: tenancy, invite, leads (only after I reply "go")

1. Migration `tenancy`: copy the SQL from 00-architecture.md sections 3.3, 3.4, 3.5, 3.6 and 3.8 exactly. Do not rename anything, do not add columns, do not add tables.
2. Migration `leads`: copy the SQL from 00-architecture.md section 3.7, including the two triggers.
3. supabase/seed.sql: two tenants (شركة أ, شركة ب), one owner per tenant, three leads in tenant A and one in tenant B. Seed is for local development only.
4. supabase/tests/leads_rls_test.sql: the seven assertions from 00-architecture.md section 3.10, verbatim. Run `npm run db:test` until all seven pass.
5. Run `npm run db:types` and commit the generated file.
6. Screens, all Arabic, all RTL, each with loading, empty, error and no-permission states:
   - /login: email + password, sign in, sign up.
   - /onboarding: create company, calls the create_tenant RPC.
   - /leads: table of leads, create-lead dialog (name required, phone optional), calls an insert on public.leads.
   - /team: members list, invite dialog (email + role), calls the invite_member RPC.
7. Copy for every state is in docs/spec/01-slice-1.md. Use it exactly, from src/i18n/ar.ts.
8. src/lib/errors.ts: map the Postgres codes and RPC messages to the Arabic strings in the packet.
9. One Playwright test: sign in, create a lead, see it in the list.
10. Run `npm run verify` until it passes. Update docs/progress.md.
11. Stop and report the six pieces of evidence listed in docs/spec/01-slice-1.md.

Constraints that override anything else in this prompt: no table, column, screen, dependency or file outside this list. If something here is ambiguous, choose the reading that keeps the invariants in AGENTS.md, write down which reading you chose in docs/progress.md, and say so in your report. Never change a committed migration. Never weaken a test.
```

## How to review it yourself

Not a replacement for the agent's report: things worth looking at with your own eyes.

1. Sign in as each seeded user in two browser profiles. Paste the other tenant's lead id into the URL. You should get the no-permission state.
2. Open DevTools, Network tab, and look at one Supabase request. The `apikey` header must be the publishable key, never a `sb_secret_` one.
3. Narrow the window to phone width. If anything reads right-to-left but is aligned to the left, the layout used physical properties.
4. Ask the agent to show you `supabase/tests/leads_rls_test.sql`. If the seven assertions are not all there, or `plan(7)` says something else, the isolation is unproven.
