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
  | 'timeout'
  | 'invalid_state'
  | 'consent_incomplete'
  | 'send_uncertain';

export interface MailStatus {
  /** The function holds a Google client id and secret. */
  configured: boolean;
  connected: boolean;
  address: string | null;
}

export type MailRecord = {
  kind: 'lead' | 'contact' | 'company';
  recordId: string;
  address: string;
};

export interface MailMessage {
  id: string;
  mailbox: string;
  from: string;
  to: string;
  subject: string;
  date: string;
  snippet: string;
  body: string;
  canReply: boolean;
  direction: 'outbound' | 'inbound';
}
export interface MailThread {
  messages: MailMessage[];
  nextCursor: string | null;
  delayed: boolean;
}
export type OutgoingMail = MailRecord & { subject: string; body: string; replyId?: string };
export interface SentMail {
  id: string;
  logged: boolean;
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
