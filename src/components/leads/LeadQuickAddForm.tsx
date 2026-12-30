import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { t } from '../../i18n';
import { mapErrorToArabic } from '../../lib/errors';
import { CITY_OPTIONS, LEAD_HEAT_OPTIONS, SOURCE_OPTIONS } from '../../lib/options';
import { zodResolver } from '../../lib/zodResolver';
import { isPhoneInput, phoneFromInput } from '../../lib/phone';
import { useCreateLeadMutation } from '../../features/leads/mutations';
import { useAutomationRunner } from '../../features/automation/useAutomation';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Input';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';

const schema = z.object({
  name: z.string().trim().min(1, t.validation.required).max(160),
  phone: z.string().trim().refine(isPhoneInput, t.validation.invalidPhone),
  whatsapp: z.string().trim().refine(isPhoneInput, t.validation.invalidPhone),
  email: z
    .string()
    .trim()
    .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), t.validation.invalidEmail),
  company_name: z.string().trim(),
  city: z.string(),
  source: z.string(),
  campaign_name: z.string().trim().max(160),
  heat: z.string(),
  notes: z.string().trim(),
});

type QuickAddValues = z.infer<typeof schema>;

/**
 * Adding a lead without leaving the list.
 *
 * The eight things a person actually has in front of him when a customer calls: who he is, how
 * to reach him, where he came from, and what was said. Everything else — the qualification
 * fields, the custom fields, the extraction from a pasted conversation — stays on the full
 * page, which the sheet links to so it does not disappear from where people look for it.
 */
export function LeadQuickAddForm({ onDone }: { onDone: () => void }) {
  const { notify } = useToast();
  const createLead = useCreateLeadMutation();
  const { run: runAutomations } = useAutomationRunner();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<QuickAddValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      phone: '',
      whatsapp: '',
      email: '',
      company_name: '',
      city: '',
      source: 'whatsapp',
      campaign_name: '',
      heat: 'warm',
      notes: '',
    },
  });

  async function onSubmit(values: QuickAddValues) {
    setServerError(null);
    try {
      await createLead.mutateAsync({
        name: values.name.trim(),
        company_name: values.company_name || null,
        job_title: null,
        phone: phoneFromInput(values.phone),
        whatsapp: phoneFromInput(values.whatsapp),
        email: values.email || null,
        city: values.city || null,
        source: values.source || null,
        campaign_name: values.campaign_name || null,
        heat: values.heat || 'warm',
        status: 'new',
        priority: 'medium',
        amount_minor: null,
        next_follow_up_at: null,
        lost_reason: null,
        notes: values.notes || null,
      });
      notify(t.leads.quickAdd.saved);
      // A new lead is the event a lead rule waits for.
      void runAutomations();
      onDone();
    } catch (error) {
      setServerError(mapErrorToArabic(error, 'save'));
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <Input label={t.leads.nameLabel} error={errors.name?.message} {...register('name')} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input
          label={t.leads.phoneLabel}
          type="tel"
          dir="ltr"
          placeholder="01012345678"
          error={errors.phone?.message}
          {...register('phone')}
        />
        <Input
          label={t.leads.whatsappLabel}
          type="tel"
          dir="ltr"
          placeholder="01012345678"
          error={errors.whatsapp?.message}
          {...register('whatsapp')}
        />
        <Input
          label={t.leads.emailLabel}
          type="email"
          dir="ltr"
          error={errors.email?.message}
          {...register('email')}
        />
        <Input label={t.leads.companyNameLabel} {...register('company_name')} />
        <SearchableSelect
          label={t.leads.cityLabel}
          value={watch('city')}
          onChange={(v) => setValue('city', v)}
          options={[{ value: '', label: t.common.none }, ...CITY_OPTIONS]}
        />
        <Input label={t.leads.campaignLabel} {...register('campaign_name')} />
        <SearchableSelect
          label={t.leads.heatLabel}
          value={watch('heat')}
          onChange={(v) => setValue('heat', v)}
          options={LEAD_HEAT_OPTIONS}
        />
        <SearchableSelect
          label={t.leads.sourceLabel}
          value={watch('source')}
          onChange={(v) => setValue('source', v)}
          options={[{ value: '', label: t.common.none }, ...SOURCE_OPTIONS]}
        />
      </div>

      <Textarea label={t.leads.notesLabel} rows={2} {...register('notes')} />

      {serverError ? <p className="text-xs font-medium text-rose-600">{serverError}</p> : null}

      <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
        <Button variant="secondary" size="sm" type="button" onClick={onDone}>
          {t.leads.cancelButton}
        </Button>
        <Button size="sm" type="submit" disabled={isSubmitting}>
          {isSubmitting ? t.common.saving : t.leads.saveButton}
        </Button>
      </div>
    </form>
  );
}
