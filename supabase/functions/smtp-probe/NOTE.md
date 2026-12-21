# smtp-probe (throwaway)

Answers one question with a real send: does `smtp.gmail.com:465` (implicit TLS) work from this
project's Edge runtime with a Gmail app password?

```bash
supabase link --project-ref fgrckbfvpztxfjlycdwi
supabase secrets set SMTP_USERNAME='<gmail address>' SMTP_PASSWORD='<app password>' SMTP_TO='<where it lands>'
supabase functions deploy smtp-probe
curl -s -X POST "https://fgrckbfvpztxfjlycdwi.supabase.co/functions/v1/smtp-probe" \
  -H "Authorization: Bearer <anon key>" -H 'Content-Type: application/json' -d '{}'
```

`{"sent":true,...}` means the mail left; check the inbox too. `{"sent":false,"error":...}` carries
the runtime's own error, which is the finding.

Delete the function and the three secrets when the answer is recorded.
