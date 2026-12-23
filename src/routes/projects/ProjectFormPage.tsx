import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { t } from '../../i18n';
import { bpToPercent, percentToBp } from '../../features/commissions/split';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { zodResolver } from '../../lib/zodResolver';
import { useProjectQuery } from '../../features/projects/queries';
import {
  useCreateProjectMutation,
  useUpdateProjectMutation,
} from '../../features/projects/mutations';
import { Button } from '../../components/ui/Button';
import { ImageUploader } from '../../components/ui/ImageUploader';
import { Input, Textarea } from '../../components/ui/Input';
import { DateField } from '../../components/ui/DateField';
import { useToast } from '../../components/ui/useToast';
import { ArrowBackIcon } from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

const projectSchema = z.object({
  commission_rate_percent: z.string(),
  name: z.string().trim().min(1, t.validation.required).max(160),
  developer: z.string().trim(),
  location: z.string().trim(),
  start_date: z.string(),
  description: z.string().trim(),
  cover_path: z.string().nullable(),
});

type ProjectFormValues = z.infer<typeof projectSchema>;

export function ProjectFormPage({ tenantId }: { tenantId: string }) {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { notify } = useToast();

  const projectQuery = useProjectQuery(id);
  const createProject = useCreateProjectMutation();
  const updateProject = useUpdateProjectMutation();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProjectFormValues>({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      name: '',
      developer: '',
      location: '',
      start_date: '',
      commission_rate_percent: '',
      description: '',
      cover_path: null,
    },
  });

  useEffect(() => {
    const project = projectQuery.data;
    if (!project) return;
    reset({
      name: project.name,
      developer: project.developer ?? '',
      location: project.location ?? '',
      start_date: project.start_date ?? '',
      commission_rate_percent: bpToPercent(project.commission_rate_bp),
      description: project.description ?? '',
      cover_path: project.cover_path,
    });
  }, [projectQuery.data, reset]);

  if (isEdit) {
    if (projectQuery.isLoading) return <LoadingState />;
    if (projectQuery.isError) {
      if (isPermissionError(projectQuery.error)) return <NoPermissionState />;
      return (
        <ErrorState
          message={mapErrorToArabic(projectQuery.error)}
          onRetry={() => void projectQuery.refetch()}
        />
      );
    }
    if (!projectQuery.data) return <NoPermissionState />;
  }

  async function onSubmit(values: ProjectFormValues) {
    setServerError(null);
    const payload = {
      name: values.name.trim(),
      developer: values.developer.trim() || null,
      location: values.location.trim() || null,
      start_date: values.start_date || null,
      commission_rate_bp: percentToBp(values.commission_rate_percent) ?? 0,
      description: values.description.trim() || null,
      cover_path: values.cover_path,
    };

    try {
      if (isEdit && id) {
        await updateProject.mutateAsync({ id, patch: payload });
        notify(t.common.toastSaved);
        navigate(`/projects/${id}`);
      } else {
        const created = await createProject.mutateAsync(payload);
        notify(t.common.toastCreated);
        navigate(`/projects/${created.id}`);
      }
    } catch (error) {
      setServerError(mapErrorToArabic(error, 'save'));
    }
  }

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          to={isEdit && id ? `/projects/${id}` : '/projects'}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{t.projects.backToProjects}</span>
        </Link>
        <h2 className="text-base font-bold text-slate-900">
          {isEdit ? t.projects.editPageTitle : t.projects.newPageTitle}
        </h2>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="crm-card animate-card-rise space-y-6 rounded-xl p-6"
      >
        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.projects.sectionIdentity}
          </h3>
          <ImageUploader
            tenantId={tenantId}
            folder="projects"
            value={watch('cover_path')}
            onChange={(next) => setValue('cover_path', next)}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label={t.projects.nameLabel}
              error={errors.name?.message}
              {...register('name')}
            />
            <Input label={t.projects.developerLabel} {...register('developer')} />
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
            {t.projects.sectionDetails}
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label={t.projects.locationLabel} {...register('location')} />
            <DateField
              label={t.projects.startDateLabel}
              value={watch('start_date')}
              onChange={(day) => setValue('start_date', day, { shouldDirty: true })}
            />
            <Input
              label={t.projects.commissionRateLabel}
              dir="ltr"
              type="text"
              inputMode="decimal"
              suffix={t.common.percentUnit}
              value={watch('commission_rate_percent') ?? ''}
              onChange={(event) =>
                setValue('commission_rate_percent', event.target.value, { shouldDirty: true })
              }
            />
          </div>
          <Textarea label={t.projects.descriptionLabel} rows={4} {...register('description')} />
        </div>

        {serverError ? <p className="text-xs font-medium text-rose-600">{serverError}</p> : null}

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <Button
            variant="secondary"
            onClick={() => navigate(isEdit && id ? `/projects/${id}` : '/projects')}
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
