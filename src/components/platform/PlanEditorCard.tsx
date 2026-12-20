import { useState } from 'react';
import { ar } from '../../i18n/ar';
import { formatMoneyEGP, parseEgpToMinor } from '../../lib/format';
import { mapErrorToArabic } from '../../lib/errors';
import { useSavePlanMutation } from '../../features/subscription/mutations';
import { planName, planTagline } from '../../features/subscription/labels';
import { isPlanCode, type Plan } from '../../features/subscription/types';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { useToast } from '../ui/useToast';

/** One plan's price, limits and availability. Saving it is the price every screen reads. */
export function PlanEditorCard({ plan }: { plan: Plan }) {
  const save = useSavePlanMutation();
  const { notify } = useToast();
  const [priceMonth, setPriceMonth] = useState(String(plan.price_month_minor / 100));
  const [priceYear, setPriceYear] = useState(String(plan.price_year_minor / 100));
  const [maxUsers, setMaxUsers] = useState(plan.max_users === null ? '' : String(plan.max_users));
  const [maxLeads, setMaxLeads] = useState(plan.max_leads === null ? '' : String(plan.max_leads));
  const [isActive, setIsActive] = useState(plan.is_active);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    if (!isPlanCode(plan.code)) return;

    const monthMinor = parseEgpToMinor(priceMonth);
    const yearMinor = parseEgpToMinor(priceYear);
    if (monthMinor === null || yearMinor === null) {
      setError(ar.validation.invalidAmount);
      return;
    }

    const users = maxUsers.trim() === '' ? null : Number(maxUsers);
    const leads = maxLeads.trim() === '' ? null : Number(maxLeads);
    if (
      (users !== null && (!Number.isInteger(users) || users < 1)) ||
      (leads !== null && (!Number.isInteger(leads) || leads < 1))
    ) {
      setError(ar.platform.unlimitedHint);
      return;
    }

    try {
      await save.mutateAsync({
        code: plan.code,
        priceMonthMinor: monthMinor,
        priceYearMinor: yearMinor,
        maxUsers: users,
        maxLeads: leads,
        isActive,
      });
      notify(ar.platform.planSaved);
    } catch (submitError) {
      setError(mapErrorToArabic(submitError, 'save'));
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-slate-900">{planName(plan.code)}</p>
          <p className="text-[11px] text-slate-500">{planTagline(plan.code)}</p>
        </div>
        <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
          />
          {ar.platform.activeLabel}
        </label>
      </div>

      <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
        {ar.platform.perMonthYearlyCol}: {formatMoneyEGP(Math.round(plan.price_year_minor / 12))}
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input
          label={ar.platform.priceMonthLabel}
          type="number"
          min={0}
          dir="ltr"
          value={priceMonth}
          onChange={(event) => setPriceMonth(event.target.value)}
        />
        <Input
          label={ar.platform.priceYearLabel}
          type="number"
          min={0}
          dir="ltr"
          value={priceYear}
          onChange={(event) => setPriceYear(event.target.value)}
        />
        <Input
          label={ar.platform.maxUsersLabel}
          type="number"
          min={1}
          dir="ltr"
          value={maxUsers}
          placeholder={ar.platform.noLimitShort}
          onChange={(event) => setMaxUsers(event.target.value)}
        />
        <Input
          label={ar.platform.maxLeadsLabel}
          type="number"
          min={1}
          dir="ltr"
          value={maxLeads}
          placeholder={ar.platform.noLimitShort}
          onChange={(event) => setMaxLeads(event.target.value)}
        />
      </div>

      {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}

      <div className="flex justify-end">
        <Button
          size="sm"
          variant="secondary"
          onClick={() => void submit()}
          disabled={save.isPending}
        >
          {ar.platform.savePlanButton}
        </Button>
      </div>
    </div>
  );
}
