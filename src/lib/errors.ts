import { ar } from '../i18n/ar';

interface DatabaseErrorLike {
  code?: string;
  message?: string;
  status?: number;
}

export function isPermissionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as DatabaseErrorLike;
  return err.code === '42501' || err.status === 403;
}

export function mapErrorToArabic(error: unknown): string {
  if (!error || typeof error !== 'object') {
    return ar.errors.genericLoad;
  }

  const err = error as DatabaseErrorLike;
  const code = err.code ?? '';
  const msg = err.message ?? '';

  if (code === '42P17') {
    console.error('RLS policy recursion detected (42P17):', err);
    return ar.errors.genericLoad;
  }

  if (msg.includes('user_not_found') || code === 'P0002') {
    return ar.errors.userNotFound;
  }

  if (msg.includes('already_in_tenant')) {
    return ar.errors.alreadyInTenant;
  }

  if (code === '23503') {
    return ar.errors.stageInUse;
  }

  if (code === '23505') {
    return ar.errors.duplicate;
  }

  if (code === '42501' || msg.includes('not_allowed')) {
    return ar.errors.notPermitted;
  }

  if (code === '28000' || msg.includes('not_authenticated') || msg.includes('no_tenant')) {
    return ar.errors.sessionExpired;
  }

  return ar.errors.genericLoad;
}
