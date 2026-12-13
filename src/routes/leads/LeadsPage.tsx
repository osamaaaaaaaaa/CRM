import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '../../lib/zodResolver';
import { z } from 'zod';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { useLeadQuery, useLeadsQuery } from '../../features/leads/queries';
import { useCreateLeadMutation } from '../../features/leads/mutations';
import type { LeadStatus } from '../../features/leads/types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Dialog } from '../../components/ui/Dialog';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

const leadSchema = z.object({
  name: z.string().trim().min(1, ar.validation.required).max(160),
  phone: z
    .string()
    .trim()
    .refine((val) => val === '' || /^\+[1-9][0-9]{7,14}$/.test(val), ar.validation.invalidPhone),
});

type LeadFormValues = z.infer<typeof leadSchema>;

const dateFormatter = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
  timeZone: 'Africa/Cairo',
  dateStyle: 'medium',
});

function formatLeadStatus(status: string): string {
  const map: Record<LeadStatus, string> = ar.leads.statuses;
  return status in map ? map[status as LeadStatus] : status;
}

export function LeadsPage() {
  const { id } = useParams<{ id?: string }>();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const leadsQuery = useLeadsQuery();
  const leadDetailQuery = useLeadQuery(id);
  const createLeadMutation = useCreateLeadMutation();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<LeadFormValues>({
    resolver: zodResolver(leadSchema),
    defaultValues: { name: '', phone: '' },
  });

  async function onCreateLead(values: LeadFormValues) {
    setServerError(null);
    try {
      await createLeadMutation.mutateAsync({
        name: values.name,
        phone: values.phone || null,
      });
      reset();
      setDialogOpen(false);
    } catch (error) {
      setServerError(mapErrorToArabic(error));
    }
  }

  if (id) {
    if (leadDetailQuery.isLoading) return <LoadingState />;
    if (leadDetailQuery.isError) {
      if (isPermissionError(leadDetailQuery.error)) {
        return <NoPermissionState />;
      }
      return (
        <ErrorState
          message={mapErrorToArabic(leadDetailQuery.error)}
          onRetry={() => void leadDetailQuery.refetch()}
        />
      );
    }
    if (!leadDetailQuery.data) {
      return <NoPermissionState />;
    }

    const lead = leadDetailQuery.data;
    return (
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-semibold text-zinc-100">{lead.name}</h1>
          <Link to="/leads" className="text-sm text-zinc-400 hover:text-zinc-200">
            {ar.leads.backToList}
          </Link>
        </div>
        <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4 space-y-2 text-sm">
          <p className="text-zinc-300">
            {ar.leads.phoneLabel}: <span dir="ltr">{lead.phone ?? '-'}</span>
          </p>
          <p className="text-zinc-300">
            {ar.leads.statusLabel}: {formatLeadStatus(lead.status)}
          </p>
          <p className="text-zinc-400">
            {ar.leads.createdAtLabel}: {dateFormatter.format(new Date(lead.created_at))}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-lg font-semibold text-zinc-100">{ar.leads.title}</h1>
        <Button
          onClick={() => {
            setServerError(null);
            setDialogOpen(true);
          }}
        >
          {ar.leads.addButton}
        </Button>
      </div>

      {leadsQuery.isLoading ? (
        <LoadingState />
      ) : leadsQuery.isError ? (
        isPermissionError(leadsQuery.error) ? (
          <NoPermissionState />
        ) : (
          <ErrorState
            message={mapErrorToArabic(leadsQuery.error)}
            onRetry={() => void leadsQuery.refetch()}
          />
        )
      ) : !leadsQuery.data || leadsQuery.data.length === 0 ? (
        <EmptyState
          message={ar.leads.empty}
          actionLabel={ar.leads.addButton}
          onAction={() => setDialogOpen(true)}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-900">
          <table className="w-full text-sm text-start">
            <thead className="border-b border-zinc-800 text-xs text-zinc-400">
              <tr>
                <th className="px-4 py-3 font-medium text-start">{ar.leads.nameLabel}</th>
                <th className="px-4 py-3 font-medium text-start">{ar.leads.phoneLabel}</th>
                <th className="px-4 py-3 font-medium text-start">{ar.leads.statusLabel}</th>
                <th className="px-4 py-3 font-medium text-start">{ar.leads.createdAtLabel}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {leadsQuery.data.map((lead) => (
                <tr key={lead.id} className="hover:bg-zinc-800/40">
                  <td className="px-4 py-3 font-medium text-zinc-100">
                    <Link to={`/leads/${lead.id}`} className="hover:underline">
                      {lead.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-zinc-300">
                    <span dir="ltr">{lead.phone ?? '-'}</span>
                  </td>
                  <td className="px-4 py-3 text-zinc-300">{formatLeadStatus(lead.status)}</td>
                  <td className="px-4 py-3 text-zinc-400">
                    {dateFormatter.format(new Date(lead.created_at))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog
        open={dialogOpen}
        title={ar.leads.dialogTitle}
        onClose={() => {
          setDialogOpen(false);
          reset();
        }}
      >
        <form onSubmit={handleSubmit(onCreateLead)} className="space-y-4" noValidate>
          <Input
            label={ar.leads.nameLabel}
            type="text"
            error={errors.name?.message}
            {...register('name')}
          />
          <Input
            label={ar.leads.phoneLabel}
            type="tel"
            dir="ltr"
            placeholder="+201001234567"
            error={errors.phone?.message}
            {...register('phone')}
          />

          {serverError ? <p className="text-xs text-red-400 text-start">{serverError}</p> : null}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => {
                setDialogOpen(false);
                reset();
              }}
            >
              {ar.leads.cancelButton}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {ar.leads.saveButton}
            </Button>
          </div>
        </form>
      </Dialog>
    </section>
  );
}
