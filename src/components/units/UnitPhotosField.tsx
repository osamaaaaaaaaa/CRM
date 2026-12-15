import { useRef, useState } from 'react';
import { ar } from '../../i18n/ar';
import {
  removeTenantImage,
  uploadTenantImage,
  useTenantImageUrlQuery,
} from '../../features/storage/api';
import { Button } from '../ui/Button';
import { PlusIcon, TrashIcon } from '../ui/Icons';

interface UnitPhotosFieldProps {
  tenantId: string;
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}

function PhotoThumb({ path }: { path: string }) {
  const urlQuery = useTenantImageUrlQuery(path);
  const url = urlQuery.data ?? null;

  return (
    <div className="h-20 w-24 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
      {url ? (
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : (
        <div className="h-full w-full animate-pulse bg-slate-100" />
      )}
    </div>
  );
}

export function UnitPhotosField({
  tenantId,
  value,
  onChange,
  disabled = false,
}: UnitPhotosFieldProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  async function handleFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;
    setUploadError(null);
    setUploading(true);
    try {
      const uploaded: string[] = [];
      for (const file of files) {
        uploaded.push(await uploadTenantImage(tenantId, 'units', file));
      }
      onChange([...value, ...uploaded]);
    } catch {
      setUploadError(ar.errors.uploadFailed);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleRemove(path: string) {
    onChange(value.filter((item) => item !== path));
    try {
      await removeTenantImage(path);
    } catch {
      // The row is what matters; a leftover object is invisible once nothing points at it.
    }
  }

  return (
    <div className="space-y-2">
      {value.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {value.map((path, index) => (
            <div key={path} className="relative">
              <PhotoThumb path={path} />
              {index === 0 ? (
                <span className="absolute bottom-1 start-1 rounded bg-slate-900/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
                  {ar.units.photosLabel}
                </span>
              ) : null}
              {!disabled ? (
                <button
                  type="button"
                  onClick={() => void handleRemove(path)}
                  aria-label={ar.units.removePhoto}
                  className="absolute -top-1.5 -end-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full border border-slate-200 bg-white text-rose-600 shadow-2xs hover:bg-rose-50"
                >
                  <TrashIcon className="h-3 w-3" />
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-slate-500">{ar.units.photosEmpty}</p>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        multiple
        onChange={(e) => void handleFiles(e)}
        className="hidden"
        disabled={disabled || uploading}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          type="button"
          disabled={disabled || uploading}
          onClick={() => fileInputRef.current?.click()}
        >
          <PlusIcon />
          {uploading ? ar.common.uploading : ar.units.addPhoto}
        </Button>
        <p className="text-[11px] text-slate-500">{ar.units.photosHint}</p>
      </div>

      {uploadError ? <p className="text-xs text-rose-600">{uploadError}</p> : null}
    </div>
  );
}
