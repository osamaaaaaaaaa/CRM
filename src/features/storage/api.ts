import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';

const BUCKET = 'tenant-assets';

export async function uploadTenantImage(
  tenantId: string,
  folder: 'workspace' | 'companies' | 'projects' | 'units',
  file: File
): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? 'png';
  const safeExt = ['png', 'jpg', 'jpeg', 'webp', 'svg'].includes(ext) ? ext : 'png';
  const path = `${tenantId}/${folder}/${crypto.randomUUID()}.${safeExt}`;

  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    cacheControl: '3600',
    upsert: true,
  });

  if (error) throw error;
  return path;
}

export async function createTenantImageUrl(
  path: string | null | undefined
): Promise<string | null> {
  if (!path) return null;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function removeTenantImage(path: string): Promise<void> {
  await supabase.storage.from(BUCKET).remove([path]);
}

export function useTenantImageUrlQuery(path: string | null | undefined) {
  return useQuery({
    queryKey: ['tenant_image_url', path ?? ''],
    queryFn: () => createTenantImageUrl(path),
    enabled: Boolean(path),
    staleTime: 1000 * 60 * 30,
  });
}
