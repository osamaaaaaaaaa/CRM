import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import type { Database } from '../../types/database';
import type { PortalKey } from './connectors';

export type PortalConnection = Database['public']['Tables']['portal_connections']['Row'];
export type UnitListing = Database['public']['Tables']['unit_listings']['Row'];

export const portalsKeys = {
  connections: ['portal_connections'] as const,
  listings: (unitId: string) => ['unit_listings', unitId] as const,
  syncAvailability: ['portal_sync_availability'] as const,
};

export async function listPortalConnections(): Promise<PortalConnection[]> {
  const { data, error } = await supabase.from('portal_connections').select('*');
  if (error) throw error;
  return data;
}

export async function listUnitListings(unitId: string): Promise<UnitListing[]> {
  const { data, error } = await supabase.from('unit_listings').select('*').eq('unit_id', unitId);
  if (error) throw error;
  return data;
}

export interface ConnectPortalInput {
  portal: PortalKey;
  apiKey: string;
  apiSecret: string | null;
  accountRef: string | null;
}

/**
 * The key is written by a `security definer` function that reads the caller's role from
 * `memberships`, so the browser never needs a write grant on the credential table and
 * never receives the key back.
 */
export async function connectPortal(input: ConnectPortalInput): Promise<PortalConnection> {
  const { data, error } = await supabase.rpc('connect_portal', {
    p_portal: input.portal,
    p_api_key: input.apiKey,
    // The RPC's args are optional strings, so "no secret" is `undefined`, not `null`.
    p_api_secret: input.apiSecret ?? undefined,
    p_account_ref: input.accountRef ?? undefined,
  });
  if (error) throw error;
  return data;
}

export async function disconnectPortal(portal: PortalKey): Promise<PortalConnection | null> {
  const { data, error } = await supabase.rpc('disconnect_portal', { p_portal: portal });
  if (error) throw error;
  return data;
}

export async function saveUnitListing(input: {
  unitId: string;
  portal: PortalKey;
  state: UnitListing['state'];
  listingUrl: string | null;
  publishedTitle: string | null;
  publishedPriceMinor: number | null;
  publishedPhotos: number;
}): Promise<void> {
  const payload: Database['public']['Tables']['unit_listings']['Insert'] = {
    unit_id: input.unitId,
    portal: input.portal,
    state: input.state,
    listing_url: input.listingUrl,
    published_title: input.publishedTitle,
    published_price_minor: input.publishedPriceMinor,
    published_photos: input.publishedPhotos,
    last_synced_at: new Date().toISOString(),
  };
  const { error } = await supabase
    .from('unit_listings')
    .upsert(payload, { onConflict: 'unit_id,portal' });
  if (error) throw error;
}

export type PortalSyncAction = 'publish' | 'pause' | 'status';

/** What `supabase/functions/portal-sync` returns on success. No key, no token, no secret. */
export interface PortalSyncResult {
  ok: true;
  portal: PortalKey;
  unitId: string;
  action: PortalSyncAction;
  state: UnitListing['state'];
  externalId: string | null;
  listingUrl: string | null;
  lastError: string | null;
  note: string | null;
  syncedAt: string;
}

/**
 * A refusal from the function, carrying its own Arabic message so the screen can show what
 * the portal said instead of a generic failure.
 */
export class PortalSyncError extends Error {
  readonly code: string;
  readonly portalMessage: string | null;

  constructor(code: string, portalMessage: string | null) {
    super(portalMessage ?? code);
    this.name = 'PortalSyncError';
    this.code = code;
    this.portalMessage = portalMessage;
  }
}

/** The function answers 4xx with `{ ok: false, code, message }`; that body is the message. */
async function describeFunctionError(error: unknown): Promise<PortalSyncError | null> {
  if (!(error instanceof FunctionsHttpError)) return null;
  try {
    // `context` is the fetch Response the SDK kept; its type is `any` upstream.
    const body = (await (error.context as Response).json()) as {
      code?: unknown;
      message?: unknown;
    };
    const code = typeof body.code === 'string' && body.code !== '' ? body.code : 'error';
    const message =
      typeof body.message === 'string' && body.message.trim() !== '' ? body.message : null;
    return new PortalSyncError(code, message);
  } catch {
    return null;
  }
}

/**
 * Is the `portal-sync` function deployed on this project?
 *
 * The screen must never offer a publish button that cannot work, and it must never make the
 * tenant press the button to find out. One cheap probe answers it before anything renders:
 * a function that is not deployed is a 404 from the functions gateway, and that 404 reaches
 * the browser as a network failure because the gateway sends it without CORS headers, while
 * a deployed function answers with its own JSON (a 400 for an action it does not know, a 401
 * for a missing session). Anything that is not a network failure means the function is there.
 */
export async function probePortalSync(): Promise<boolean> {
  try {
    const { error } = await supabase.functions.invoke('portal-sync', {
      body: { action: 'ping' },
    });
    if (!error) return true;
    return error instanceof FunctionsHttpError;
  } catch {
    return false;
  }
}

export interface SyncPortalListingInput {
  unitId: string;
  portal: PortalKey;
  action: PortalSyncAction;
  /** Only for a unit whose CRM type is too coarse for the portal (commercial). */
  propertyType?: string | null;
}

/**
 * Publish, pause or re-read one unit's listing on a portal. The server decides the tenant
 * and the caller's role from the session, so nothing here says who is asking.
 */
export async function syncPortalListing(input: SyncPortalListingInput): Promise<PortalSyncResult> {
  const { data, error } = await supabase.functions.invoke<PortalSyncResult>('portal-sync', {
    body: {
      action: input.action,
      unitId: input.unitId,
      portal: input.portal,
      ...(input.propertyType ? { propertyType: input.propertyType } : {}),
    },
  });
  if (error) {
    const described = await describeFunctionError(error);
    if (described) throw described;
    throw new PortalSyncError('unavailable', null);
  }
  if (!data || data.ok !== true) throw new PortalSyncError('unexpected', null);
  return data;
}

export function usePortalSyncAvailabilityQuery() {
  return useQuery({
    queryKey: portalsKeys.syncAvailability,
    queryFn: probePortalSync,
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
}

export function usePortalConnectionsQuery() {
  return useQuery({
    queryKey: portalsKeys.connections,
    queryFn: listPortalConnections,
  });
}

export function useUnitListingsQuery(unitId: string) {
  return useQuery({
    queryKey: portalsKeys.listings(unitId),
    queryFn: () => listUnitListings(unitId),
    enabled: unitId !== '',
  });
}

export function useConnectPortalMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: connectPortal,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: portalsKeys.connections });
    },
  });
}

export function useDisconnectPortalMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: disconnectPortal,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: portalsKeys.connections });
    },
  });
}

export function usePortalSyncMutation(unitId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: syncPortalListing,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: portalsKeys.listings(unitId) });
      void queryClient.invalidateQueries({ queryKey: portalsKeys.connections });
    },
  });
}

export function useSaveUnitListingMutation(unitId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saveUnitListing,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: portalsKeys.listings(unitId) });
    },
  });
}
