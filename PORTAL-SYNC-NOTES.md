# Portal publishing + five honesty and lint fixes

Base: the **stage 3b deployed source** (quick-add sheet, plain-outcome save confirmations,
stored activation requests, plain-format dates, list pagination, member invite by link). Nothing
from that tree was dropped; the files below are the only ones touched.

## Portal change set (the original brief)

| File                                      | State  | What it does                                                                                                                                                                                                                                                |
| ----------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `supabase/functions/portal-sync/index.ts` | new    | The sync function: checks the bearer and the caller's role from `memberships`, reads the tenant's credential with the service key, calls Property Finder, writes the outcome to `unit_listings`. Refuses Aqarmap and OLX with the reason. **Not deployed.** |
| `src/features/portals/export.ts`          | new    | Export package and per-portal feed, with each unit photo path resolved to a signed URL in the private `tenant-assets` bucket (7-day TTL).                                                                                                                   |
| `src/features/portals/queries.ts`         | edited | `syncPortalListing`, `PortalSyncError`, `usePortalSyncMutation`, `probePortalSync` / `usePortalSyncAvailabilityQuery`.                                                                                                                                      |
| `src/routes/units/UnitListingPage.tsx`    | edited | Publish/pause/status for Property Finder only, gated on connected + function available; the client-side "mark as published" write is deleted; export-only portals lose their publish buttons; the photo-missing notice.                                     |
| `src/i18n/ar.ts`                          | edited | The portal listing block: new strings, `syncUnavailableHint`, `syncChecking`, `linkRecordedHint`, `photosMissing`, Property Finder property types. `markPublished` and `retry` removed with their buttons.                                                  |
| `src/features/portals/export.test.ts`     | new    | 5 checks on the package and the feed.                                                                                                                                                                                                                       |
| `src/features/portals/portalSync.test.ts` | new    | 16 checks on the function.                                                                                                                                                                                                                                  |

## The five follow-up fixes

1. **`src/routes/join/JoinPage.tsx`** - `react-hooks/set-state-in-effect`. The double-accept
   guard is a `useRef` set before the call, not a state write in the effect. The accept is
   fire-once per mount: a re-render cannot start a second one, and the guard survives the state
   updates the call itself makes. The «بندخّلك» line now renders while the state is still `idle`
   with a session present, which is exactly the window the old `'joining'` state covered.
   `src/routes/join/JoinPage.test.tsx` (new, 3 tests) proves it: one accept across two forced
   re-renders, the joining line while in flight, and no retry after a refused token.
2. **`src/components/platform/ActivationRequestsCard.tsx`** - `react-hooks/set-state-in-effect`.
   Rewritten to the codebase's react-query pattern: `useQuery` for the queue and a `useMutation`
   that invalidates it, instead of a fetch-in-effect and a hand-patched list.
3. **`src/components/team/InviteMemberSheet.tsx`** - `@typescript-eslint/no-unused-vars`:
   `catch (error)` is now `catch`.
4. **`src/features/portals/export.ts`** - the package no longer stamps `urlsExpireAt` when it
   carries no links: a unit with no photos has nothing to expire. The zero-photo test asserts
   the key is absent and that no feed carries an `<image>`.
5. **`src/routes/units/UnitListingPage.tsx`** - after an export or a feed download, if any photo
   could not be linked the screen says it next to the photo chip, e.g. «1 من 1 صور مش اتوصلت»,
   instead of leaving the number inside the downloaded file.

## The thing not to re-implement

`portal-sync` is not deployed (the functions gateway answers 404 NOT_FOUND). The publish buttons
render disabled with the reason next to them. Availability comes from `probePortalSync()`: one
`functions.invoke('portal-sync', { body: { action: 'ping' } })` before anything renders, cached
10 minutes. **Deploy the function and the buttons light up on their own.** Do not add a flag, and
do not re-add a client-side write that marks a listing published.

## Verified on this tree

`npx tsc --noEmit` clean · `npx eslint .` **0 errors** (29 pre-existing warnings) ·
`npx vitest run` 66 files / 601 tests pass · `npx vite build` ok · prettier clean on every
touched file.

`dist/` was built from this tree with `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` set
to the live project. The bundle is `dist/assets/index-BPkFHioY.js`.

## Still blocked

- Deploying `portal-sync` needs a Supabase personal access token (the CLI stops with "Access
  token not provided").
- Publishing needs a Property Finder API key + secret from PF Expert → Developer Resources →
  API Credentials (type: API Integration), entered at `/settings/portals`.
- Aqarmap has no public write API: export-only by design. OLX Egypt waits on OLX developer
  support enabling the XML feed for the agency account.
