import { useRef, useState } from 'react';
import { ar } from '../../i18n/ar';
import {
  removeTenantImage,
  uploadTenantImage,
  useTenantImageUrlQuery,
} from '../../features/storage/api';
import { Button } from './Button';
import { TrashIcon, UploadIcon } from './Icons';

interface ImageUploaderProps {
  tenantId: string;
  folder: 'workspace' | 'companies' | 'projects' | 'units';
  value: string | null;
  onChange: (nextPath: string | null) => void;
  disabled?: boolean;
}

export function ImageUploader({
  tenantId,
  folder,
  value,
  onChange,
  disabled = false,
}: ImageUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const previewQuery = useTenantImageUrlQuery(value);
  const previewUrl = value ? (previewQuery.data ?? null) : null;

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const nextPath = await uploadTenantImage(tenantId, folder, file);
      onChange(nextPath);
    } catch {
      setUploadError(ar.errors.uploadFailed);
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  async function handleRemove() {
    if (!value) return;
    const prev = value;
    onChange(null);
    try {
      await removeTenantImage(prev);
    } catch {
      // Ignore cleanup failure after detaching reference
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-4">
        <div className="flex h-15 w-15 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-2xs transition-transform duration-200 hover:scale-105">
          {previewUrl ? (
            <img src={previewUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <img src="/logo.png" alt="" className="h-8 w-8 rounded-md opacity-70" />
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={(e) => void handleFileSelect(e)}
              className="hidden"
              disabled={disabled || uploading}
            />
            <Button
              variant="secondary"
              size="sm"
              disabled={disabled || uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              <UploadIcon className="h-3.5 w-3.5" />
              {uploading
                ? ar.common.uploading
                : value
                  ? ar.common.changeLogo
                  : ar.common.uploadLogo}
            </Button>

            {value && !disabled ? (
              <Button variant="danger" size="sm" onClick={() => void handleRemove()}>
                <TrashIcon className="h-3.5 w-3.5" />
                {ar.common.removeLogo}
              </Button>
            ) : null}
          </div>
          <p className="text-[11px] text-slate-500">{ar.common.logoHint}</p>
        </div>
      </div>

      {uploadError ? <p className="text-xs text-rose-600">{uploadError}</p> : null}
    </div>
  );
}
