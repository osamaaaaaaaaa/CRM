/**
 * Shapes shared by the email slice: the mailbox a user connected, one message,
 * the thread with a customer, and what a record page has to hand the panel.
 */

export type MailErrorCode =
  | 'not_configured'
  | 'not_deployed'
  | 'unauthorized'
  | 'not_connected'
  | 'needs_reconnect'
  | 'bad_request'
  | 'bad_response'
  | 'google_error'
  | 'db_error'
  | 'network'
  | 'timeout';

export interface MailStatus {
  /** The function holds a Google client id and secret. */
  configured: boolean;
  connected: boolean;
  address: string | null;
}

export interface MailAccount {
  id: string;
  address: string;
  scopes: string[];
  status: string;
  connected_at: string;
  last_used_at: string | null;
}

export interface MailMessage {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  /** ISO timestamp. */
  date: string;
  snippet: string;
  body: string;
  messageId: string | null;
}

export interface MailThread {
  address: string;
  mailbox: string;
  messages: MailMessage[];
}

export interface OutgoingMail {
  to: string;
  subject: string;
  body: string;
  threadId?: string | null;
  inReplyTo?: string | null;
  references?: string | null;
}

export interface SentMail {
  id: string;
  threadId: string;
  from: string;
}

/**
 * What a record page passes in. `address` is the customer's address on the
 * record; `addressEditable` is true where the record has none of its own (a
 * company holds no email column) so the panel asks for one instead of refusing.
 */
export interface MailTarget {
  recordName: string;
  address: string | null;
  addressEditable: boolean;
  /** The app path the Google consent screen returns to. */
  returnPath: string;
  leadId: string | null;
  contactId: string | null;
  companyId: string | null;
  dealId: string | null;
}

export type MailVia = 'gmail' | 'mail_client';
