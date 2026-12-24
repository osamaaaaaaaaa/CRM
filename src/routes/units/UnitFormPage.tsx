import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { t } from '../../i18n';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { minorToEgpInput, parseEgpToMinor } from '../../lib/format';
import { UNIT_STATUS_OPTIONS, UNIT_TYPE_OPTIONS } from '../../lib/options';
import { zodResolver } from '../../lib/zodResolver';
import { useDealsQuery } from '../../features/deals/queries';
import { useProjectsQuery } from '../../features/projects/queries';
import { useUnitPhotosQuery, useUnitQuery } from '../../features/units/queries';
import {
  useAddUnitPhotoMutation,
  useCreateUnitMutation,
  useDeleteUnitPhotoMutation,
  useUpdateUnitMutation,
} from '../../features/units/mutations';
import { removeTenantImage } from '../../features/storage/api';
import { UnitPhotosField } from '../../components/units/UnitPhotosField';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Input';
import { MoneyField } from '../../components/ui/MoneyField';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { ArrowBackIcon } from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

const unitSchema = z.object({
  project_id: z.string().min(1, t.validation.required),
  code: z.string().trim().min(1, t.validation.required).max(40),
  unit_type: z.string(),
  area_sqm: z.string().trim(),
  bedrooms: z.string().trim(),
  bathrooms: z.string().trim(),
  floor: z.string().trim(),
  building: z.string().trim(),
  price_egp: z
    .string()
    .trim()
    .refine((value) => value === '' || parseEgpToMinor(value) !== null, {
      message: t.validation.invalidAmount,
    }),
  status: z.string(),
  notes: z.string().trim(),
});

type UnitFormValues = z.infer<typeof unitSchema>;

function toWholeNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed);
}

function toArea(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.round(parsed * 100) / 100;
}

export function UnitFormPage({ tenantId }: { tenantId: string }) {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { notify } = useToast();

  const projectsQuery = useProjectsQuery();
  const dealsQuery = useDealsQuery();
  const unitQuery = useUnitQuery(id);
  const photosQuery = useUnitPhotosQuery();
  const createUnit = useCreateUnitMutation();
  const updateUnit = useUpdateUnitMutation();
  const addPhoto = useAddUnitPhotoMutation();
  const deletePhoto = useDeleteUnitPhotoMutation();
  const [serverError, setServerError] = useState<string | null>(null);
  const [photoPaths, setPhotoPaths] = useState<string[]>([]);

  const projects = useMemo(() => projectsQuery.data ?? [], [projectsQuery.data]);
  // A unit is sold by at most one deal; `units.deal_id` holds that link, and the form is where
  // someone editing the unit expects to see it. The deal form writes it, so this only reads.
  const linkedDeal = useMemo(() => {
    const dealId = unitQuery.data?.deal_id;
    if (!dealId) return null;
    return (dealsQuery.data ?? []).find((deal) => deal.id === dealId) ?? null;
  }, [unitQuery.data?.deal_id, dealsQuery.data]);
  const presetProjectId = searchParams.get('project') ?? '';

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<UnitFormValues>({
    resolver: zodResolver(unitSchema),
    defaultValues: {
      project_id: presetProjectId,
      code: '',
      unit_type: 'residential',
      area_sqm: '',
      bedrooms: '',
      bathrooms: '',
      floor: '',
      building: '',
      price_egp: '',
      status: 'available',
      notes: '',
    },
  });

  useEffect(() => {
    const unit = unitQuery.data;
    if (!unit) return;
    reset({
      project_id: unit.project_id,
      code: unit.code,
      unit_type: unit.unit_type,
      area_sqm: unit.area_sqm === null ? '' : String(unit.area_sqm),
      bedrooms: unit.bedrooms === null ? '' : String(unit.bedrooms),
      bathrooms: unit.bathrooms === null ? '' : String(unit.bathrooms),
      floor: unit.floor ?? '',
      building: unit.building ?? '',
      price_egp: minorToEgpInput(unit.price_minor),
      status: unit.status,
      notes: unit.notes ?? '',
    });
  }, [unitQuery.data, reset]);

  useEffect(() => {
    if (!isEdit || !id) return;
    if (!photosQuery.data) return;
    setPhotoPaths(
      photosQuery.data
        .filter((photo) => photo.unit_id === id)
        .sort((a, b) => a.position - b.position)
        .map((photo) => photo.path)
    );
  }, [photosQuery.data, id, isEdit]);

  if (isEdit) {
    if (unitQuery.isLoading) return <LoadingState />;
    if (unitQuery.isError) {
      if (isPermissionError(unitQuery.error)) return <NoPermissionState />;
      return (
        <ErrorState
          message={mapErrorToArabic(unitQuery.error)}
          onRetry={() => void unitQuery.refetch()}
        />
      );
    }
    if (!unitQuery.data) return <NoPermissionState />;
  }

  if (projectsQuery.isLoading) return <LoadingState />;

  if (projects.length === 0) {
    return (
      <section className="mx-auto max-w-2xl space-y-4">
        <h2 className="text-base font-bold text-slate-900">{t.units.newPageTitle}</h2>
        <div className="crm-card rounded-xl p-6 text-sm text-slate-600">
          {t.units.noProjectsYet}
        </div>
        <Button onClick={() => navigate('/projects/new')}>{t.projects.addButton}</Button>
      </section>
    );
  }

  async function syncPhotos(unitId: string) {
    const existing = (photosQuery.data ?? []).filter((photo) => photo.unit_id === unitId);
    const kept = new Set(photoPaths);
    for (const photo of existing) {
      if (!kept.has(photo.path)) {
        await deletePhoto.mutateAsync(photo.id);
        try {
          await removeTenantImage(photo.path);
        } catch {
          // The row is gone; an orphan object is harmless.
        }
      }
    }
    const existingPaths = new Set(existing.map((photo) => photo.path));
    let position = existing.length;
    for (const path of photoPaths) {
      if (existingPaths.has(path)) continue;
      await addPhoto.mutateAsync({ unit_id: unitId, path, position });
      position += 1;
    }
  }

  async function onSubmit(values: UnitFormValues) {
    setServerError(null);
    const payload = {
      project_id: values.project_id,
      code: values.code.trim(),
      unit_type: values.unit_type,
      area_sqm: toArea(values.area_sqm),
      bedrooms: toWholeNumber(values.bedrooms),
      bathrooms: toWholeNumber(values.bathrooms),
      floor: values.floor.trim() || null,
      building: values.building.trim() || null,
      price_minor: parseEgpToMinor(values.price_egp) ?? 0,
      status: values.status,
      notes: values.notes.trim() || null,
    };

    try {
      if (isEdit && id) {
        await updateUnit.mutateAsync({ id, patch: payload });
        await syncPhotos(id);
        notify(t.common.toastSaved);
        navigate(`/units/${id}`);
      } else {
        const created = await createUnit.mutateAsync(payload);
        await syncPhotos(created.id);
        notify(t.common.toastCreated);
        navigate(`/units/${created.id}`);
      }
    } catch (error) {
      setServerError(mapErrorToArabic(error, 'save'));
    }
  }

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          to={isEdit && id ? `/units/${id}` : '/units'}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{t.units.backToUnits}</span>
        </Link>
        <h2 className="text-base font-bold text-slate-900">
          {isEdit ? t.units.editPageTitle : t.units.newPageTitle}
        </h2>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="crm-card animate-card-rise space-y-6 rounded-xl p-6"
      >
        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.units.sectionIdentity}
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SearchableSelect
              label={t.units.projectLabel}
              required
              value={watch('project_id')}
              onChange={(value) => setValue('project_id', value)}
              options={projects.map((project) => ({ value: project.id, label: project.name }))}
              error={errors.project_id?.message}
            />
            <Input
              label={t.units.codeLabel}
              dir="ltr"
              required
              error={errors.code?.message}
              {...register('code')}
            />
          </div>
          {linkedDeal ? (
            <p className="text-[11px] text-slate-500">
              {t.units.linkedDealTitle}:{' '}
              <Link
                to={`/deals/${linkedDeal.id}`}
                className="font-medium text-blue-600 hover:underline"
              >
                {linkedDeal.title}
              </Link>
            </p>
          ) : null}
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.units.sectionSpecs}
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <SearchableSelect
              label={t.units.typeLabel}
              value={watch('unit_type')}
              onChange={(value) => setValue('unit_type', value)}
              options={UNIT_TYPE_OPTIONS}
            />
            <Input
              label={t.units.areaLabel}
              type="number"
              dir="ltr"
              min="0"
              suffix={t.units.areaSuffix}
              {...register('area_sqm')}
            />
            <Input
              label={t.units.bedroomsLabel}
              type="number"
              dir="ltr"
              min="0"
              {...register('bedrooms')}
            />
            <Input
              label={t.units.bathroomsLabel}
              type="number"
              dir="ltr"
              min="0"
              {...register('bathrooms')}
            />
            <Input
              label={t.units.floorLabel}
              placeholder={t.units.floorPlaceholder}
              {...register('floor')}
            />
            <Input
              label={t.units.buildingLabel}
              placeholder={t.units.buildingPlaceholder}
              {...register('building')}
            />
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.units.sectionPrice}
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <MoneyField
              label={t.units.priceLabel}
              value={watch('price_egp')}
              onChange={(value) => setValue('price_egp', value, { shouldDirty: true })}
              error={errors.price_egp?.message}
            />
            <SearchableSelect
              label={t.units.statusLabel}
              value={watch('status')}
              onChange={(value) => setValue('status', value)}
              options={UNIT_STATUS_OPTIONS}
            />
          </div>
          <p className="text-[11px] text-slate-500">{t.units.statusChangeHint}</p>
          <Textarea label={t.units.notesLabel} rows={3} {...register('notes')} />
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.units.sectionPhotos}
          </h3>
          <UnitPhotosField
            tenantId={tenantId}
            value={photoPaths}
            onChange={setPhotoPaths}
            disabled={isSubmitting}
          />
        </div>

        {serverError ? <p className="text-xs font-medium text-rose-600">{serverError}</p> : null}

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <Button
            variant="secondary"
            onClick={() => navigate(isEdit && id ? `/units/${id}` : '/units')}
          >
            {t.common.cancel}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {t.common.save}
          </Button>
        </div>
      </form>
    </section>
  );
}
