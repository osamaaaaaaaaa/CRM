# `ai-assist` edge function

The only server-side surface for the three AI assists: a lead summary with a
next step, a WhatsApp follow-up draft, and lead extraction from a pasted
conversation. The provider key lives in this function's secrets, never in the
browser bundle.

## Turn it on

1. Get a key from [Google AI Studio](https://aistudio.google.com/apikey) (Gemini
   is the default provider).
2. Store it as a secret on the project:

   ```bash
   supabase secrets set GEMINI_API_KEY=... --project-ref fgrckbfvpztxfjlycdwi
   ```

3. Deploy the function:

   ```bash
   supabase functions deploy ai-assist --project-ref fgrckbfvpztxfjlycdwi
   ```

Until both steps are done the CRM still works: the AI buttons show «الـ AI مش
متظبط لسه» and nothing else changes.

## Optional settings

| Secret                                 | Default             | Meaning                                                                                                    |
| -------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------- |
| `AI_PROVIDER`                          | `gemini`            | `gemini`, `openai` or `anthropic`.                                                                         |
| `AI_MODEL`                             | `gemini-4-hydrogen` | Any model id for the chosen provider. Required for `openai` and `anthropic`, which have no pinned default. |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` | —                   | Used instead of `GEMINI_API_KEY` when that provider is selected. `AI_API_KEY` works for any provider.      |

The model id is defined once, in `provider.ts` (`defaultModel`).

## Contract

`POST /functions/v1/ai-assist` with the signed-in user's bearer token.

```jsonc
// request
{ "action": "status" }
{ "action": "summarize", "record": { /* see prompts.ts RecordSnapshot */ } }
{ "action": "followup",  "record": { /* same */ } }
{ "action": "extract",   "conversation": "..." }

// response
{ "ok": true, "configured": true, "provider": "gemini", "model": "..." }   // status
{ "ok": true, "provider": "gemini", "model": "...", "data": { ... } }      // assist
{ "ok": false, "code": "not_configured" | "unauthorized" | "bad_request" | "provider_error" | "timeout" | "bad_response" }
```

The function does no database reads. The browser sends the record it already
holds under row-level security, and the function only builds the prompt and
calls the provider. The caller's JWT is checked against the project's auth
endpoint first, so the function cannot be used as an open proxy.

## Tests

`src/features/ai/provider.test.ts` exercises `provider.ts` against mocked
provider responses (request shape, text extraction, JSON recovery, model
resolution). No real model call is made anywhere in the suite.
