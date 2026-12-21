/**
 * THROWAWAY PROBE — delete after the answer is known.
 *
 * The question it answers, with a real email and nothing else: can this project's Edge runtime
 * open an implicit-TLS SMTP connection to smtp.gmail.com on port 465 and authenticate with a
 * Gmail app password? The current limits page blocks 25 and 587 only, and issue #21977 reports
 * 465 working, but a plan is not a result — this sends the mail and returns what happened.
 *
 * Secrets it reads (set with `supabase secrets set`):
 *   SMTP_USERNAME  the Gmail address, e.g. someone@gmail.com
 *   SMTP_PASSWORD  the app password, 16 characters, no spaces
 *   SMTP_TO        where the test lands (comma separated for more than one)
 */
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

Deno.serve(async () => {
  const username = Deno.env.get('SMTP_USERNAME');
  const password = Deno.env.get('SMTP_PASSWORD');
  const to = Deno.env.get('SMTP_TO');

  if (!username || !password || !to) {
    return json(
      { sent: false, error: 'missing SMTP_USERNAME, SMTP_PASSWORD or SMTP_TO' },
      500
    );
  }

  const client = new SMTPClient({
    connection: {
      hostname: 'smtp.gmail.com',
      port: 465,
      tls: true,
      auth: { username, password },
    },
  });

  try {
    await client.send({
      from: username,
      to: to.split(',').map((address) => address.trim()),
      subject: 'اختبار إرسال من رَوافد',
      content: `Probe at ${new Date().toISOString()} — smtp.gmail.com:465 with TLS.`,
    });
    await client.close();
    return json({ sent: true, at: new Date().toISOString(), from: username }, 200);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return json({ sent: false, error: message }, 502);
  }
});
