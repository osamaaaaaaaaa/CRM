import {
  base64UrlEncode,
  buildMimeMessage,
  encodeUtf8,
  normalizeEmail,
  parseMessage,
  type GmailMessage,
  type OutgoingMessage,
  type ParsedMail,
} from './gmail.ts';
import { pkceChallenge } from './guard.ts';

export class MailError extends Error {
  constructor(
    public code: string,
    public status = 502
  ) {
    super(code);
  }
}
export interface ProviderTokens {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
}
interface ProviderConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}
interface ProviderPage {
  ids: string[];
  next: string | null;
}
interface Outgoing extends OutgoingMessage {
  threadId?: string;
}

export interface MailProvider {
  id: string;
  scopes: readonly string[];
  authorize(nonce: string, verifier: string): Promise<string>;
  exchange(code: string, verifier: string): Promise<ProviderTokens>;
  refresh(refresh: string): Promise<ProviderTokens>;
  profile(token: string): Promise<string | null>;
  list(token: string, query: string, cursor: string | null): Promise<ProviderPage>;
  message(token: string, id: string): Promise<ParsedMail | null>;
  send(token: string, mail: Outgoing): Promise<{ id?: string; threadId?: string }>;
  revoke(refresh: string): Promise<boolean>;
}

export const gmailScopes = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
] as const;

export function gmailProvider(config: () => ProviderConfig, request: typeof fetch): MailProvider {
  const base = 'https://gmail.googleapis.com/gmail/v1/users/me';
  async function api<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
    const response = await request(`${base}/${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
    if (response.status === 401) throw new MailError('needs_reconnect', 409);
    if (response.status === 404) throw new MailError('message_missing', 404);
    if (response.status === 400) throw new MailError('google_bad_request', 502);
    if (!response.ok) throw new MailError('google_error');
    return (await response.json()) as T;
  }
  function form(url: string, params: Record<string, string>) {
    return request(url, { method: 'POST', body: new URLSearchParams(params) });
  }
  async function token(params: Record<string, string>): Promise<ProviderTokens> {
    const { clientId, clientSecret } = config();
    const response = await form('https://oauth2.googleapis.com/token', {
      client_id: clientId,
      client_secret: clientSecret,
      ...params,
    });
    return (await response.json()) as ProviderTokens;
  }
  return {
    id: 'gmail',
    scopes: gmailScopes,
    async authorize(nonce, verifier) {
      const { clientId, redirectUri } = config();
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: gmailScopes.join(' '),
        access_type: 'offline',
        prompt: 'consent select_account',
        state: nonce,
        code_challenge_method: 'S256',
        code_challenge: await pkceChallenge(verifier),
      });
      return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
    },
    exchange(code, verifier) {
      return token({
        code,
        code_verifier: verifier,
        redirect_uri: config().redirectUri,
        grant_type: 'authorization_code',
      });
    },
    refresh(refresh_token) {
      return token({ refresh_token, grant_type: 'refresh_token' });
    },
    async profile(access) {
      const { emailAddress } = await api<{ emailAddress?: string }>(access, 'profile');
      return normalizeEmail(emailAddress);
    },
    async list(access, query, cursor) {
      const params = new URLSearchParams({ q: query, maxResults: '12' });
      if (cursor) params.set('pageToken', cursor);
      const page = await api<{ messages?: Array<{ id: string }>; nextPageToken?: string }>(
        access,
        `messages?${params}`
      );
      return {
        ids: (page.messages ?? []).flatMap((part) =>
          typeof part.id === 'string' ? [part.id] : []
        ),
        next: page.nextPageToken ?? null,
      };
    },
    async message(access, id) {
      try {
        return parseMessage(
          await api<GmailMessage>(access, `messages/${encodeURIComponent(id)}?format=full`)
        );
      } catch (e) {
        if (e instanceof MailError && e.code === 'message_missing') return null;
        throw e;
      }
    },
    send(access, mail) {
      return api(access, 'messages/send', {
        method: 'POST',
        body: JSON.stringify({
          raw: base64UrlEncode(encodeUtf8(buildMimeMessage(mail))),
          ...(mail.threadId ? { threadId: mail.threadId } : {}),
        }),
      });
    },
    async revoke(refresh) {
      return (await form('https://oauth2.googleapis.com/revoke', { token: refresh })).ok;
    },
  };
}
