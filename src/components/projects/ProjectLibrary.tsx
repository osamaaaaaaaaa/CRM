import { useState } from 'react';
import { ar } from '../../i18n/ar';
import { mapErrorToArabic } from '../../lib/errors';
import { fillTemplate } from '../../lib/template';
import { formatMoneyEGP, parseEgpToMinor } from '../../lib/format';
import { formatUnitTypeLabel } from '../../lib/options';
import type { Project } from '../../features/projects/types';
import {
  useAddProjectMaterialMutation,
  useAddProjectPaymentPlanMutation,
  useAddProjectUnitTypeMutation,
  useDeleteProjectLibraryRowMutation,
  useProjectMaterialsQuery,
  useProjectPaymentPlansQuery,
  useProjectUnitTypesQuery,
} from '../../features/projects/library';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Input } from '../ui/Input';
import { SearchableSelect, type SelectOption } from '../ui/SearchableSelect';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/useToast';
import { PlusIcon, TrashIcon } from '../ui/Icons';

const UNIT_TYPE_OPTIONS: SelectOption[] = (
  Object.keys(ar.units.types) as Array<keyof typeof ar.units.types>
).map((key) => ({ value: String(key), label: ar.units.types[key] }));

const MATERIAL_KIND_OPTIONS: SelectOption[] = (
  Object.keys(ar.projects.materialKinds) as Array<keyof typeof ar.projects.materialKinds>
).map((key) => ({ value: String(key), label: ar.projects.materialKinds[key] }));

interface ProjectLibraryProps {
  project: Project;
  canManage: boolean;
}

type SheetKind = 'price' | 'plan' | 'material' | null;
type DeleteTarget = {
  table: 'project_unit_types' | 'project_payment_plans' | 'project_materials';
  id: string;
} | null;

/**
 * The library half of a project page: the price list, the payment plans on offer and the
 * material an agent opens in a meeting. Reading is every member's; adding and removing is
 * the owner's and admin's, which is also what the database policies allow.
 */
export function ProjectLibrary({ project, canManage }: ProjectLibraryProps) {
  const { notify } = useToast();
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const [error, setError] = useState<string | null>(null);

  const unitTypesQuery = useProjectUnitTypesQuery(project.id);
  const plansQuery = useProjectPaymentPlansQuery(project.id);
  const materialsQuery = useProjectMaterialsQuery(project.id);

  const addUnitType = useAddProjectUnitTypeMutation(project.id);
  const addPlan = useAddProjectPaymentPlanMutation(project.id);
  const addMaterial = useAddProjectMaterialMutation(project.id);
  const removeRow = useDeleteProjectLibraryRowMutation(project.id);

  // Price list form
  const [priceName, setPriceName] = useState('');
  const [priceType, setPriceType] = useState('residential');
  const [bedrooms, setBedrooms] = useState('');
  const [areaFrom, setAreaFrom] = useState('');
  const [areaTo, setAreaTo] = useState('');
  const [priceFrom, setPriceFrom] = useState('');
  const [pricePerSqm, setPricePerSqm] = useState('');
  // Payment plan form
  const [planName, setPlanName] = useState('');
  const [downPayment, setDownPayment] = useState('10');
  const [years, setYears] = useState('7');
  const [perYear, setPerYear] = useState('4');
  // Material form
  const [materialTitle, setMaterialTitle] = useState('');
  const [materialKind, setMaterialKind] = useState('brochure');
  const [materialUrl, setMaterialUrl] = useState('');

  function resetForms() {
    setPriceName('');
    setPriceType('residential');
    setBedrooms('');
    setAreaFrom('');
    setAreaTo('');
    setPriceFrom('');
    setPricePerSqm('');
    setPlanName('');
    setDownPayment('10');
    setYears('7');
    setPerYear('4');
    setMaterialTitle('');
    setMaterialKind('brochure');
    setMaterialUrl('');
    setError(null);
  }

  async function submitPrice() {
    setError(null);
    if (!priceName.trim()) {
      setError(ar.projects.libraryErrors.priceName);
      return;
    }
    try {
      await addUnitType.mutateAsync({
        name: priceName.trim(),
        unit_type: priceType,
        bedrooms: bedrooms ? Number(bedrooms) : null,
        area_from_sqm: areaFrom ? Number(areaFrom) : null,
        area_to_sqm: areaTo ? Number(areaTo) : null,
        price_from_minor: parseEgpToMinor(priceFrom) ?? 0,
        price_per_sqm_minor: pricePerSqm ? (parseEgpToMinor(pricePerSqm) ?? null) : null,
        notes: null,
      });
      notify(ar.projects.librarySaved);
      setSheet(null);
      resetForms();
    } catch (caught) {
      setError(mapErrorToArabic(caught, 'save'));
    }
  }

  async function submitPlan() {
    setError(null);
    if (!planName.trim()) {
      setError(ar.projects.libraryErrors.planName);
      return;
    }
    try {
      await addPlan.mutateAsync({
        name: planName.trim(),
        down_payment_bp: Math.round(Number(downPayment || '0') * 100),
        years: Number(years || '1'),
        installments_per_year: Number(perYear || '1'),
        notes: null,
      });
      notify(ar.projects.librarySaved);
      setSheet(null);
      resetForms();
    } catch (caught) {
      setError(mapErrorToArabic(caught, 'save'));
    }
  }

  async function submitMaterial() {
    setError(null);
    if (!materialTitle.trim() || !materialUrl.trim()) {
      setError(ar.projects.libraryErrors.material);
      return;
    }
    try {
      await addMaterial.mutateAsync({
        title: materialTitle.trim(),
        kind: materialKind,
        url: materialUrl.trim(),
      });
      notify(ar.projects.librarySaved);
      setSheet(null);
      resetForms();
    } catch (caught) {
      setError(mapErrorToArabic(caught, 'save'));
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await removeRow.mutateAsync(deleteTarget);
      notify(ar.projects.librarySaved);
    } catch (caught) {
      setError(mapErrorToArabic(caught, 'save'));
    } finally {
      setDeleteTarget(null);
    }
  }

  const unitTypes = unitTypesQuery.data ?? [];
  const plans = plansQuery.data ?? [];
  const materials = materialsQuery.data ?? [];

  return (
    <div className="space-y-4">
      <div className="crm-card overflow-hidden rounded-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{ar.projects.priceListTitle}</h3>
            <p className="text-[11px] text-slate-500">{ar.projects.priceListHint}</p>
          </div>
          {canManage ? (
            <Button variant="secondary" size="sm" onClick={() => setSheet('price')}>
              <PlusIcon />
              {ar.projects.addPriceRow}
            </Button>
          ) : null}
        </div>
        {unitTypesQuery.isLoading ? (
          <p className="px-4 py-6 text-center text-xs text-slate-400">{ar.app.loading}</p>
        ) : unitTypes.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-slate-400">
            {ar.projects.priceListEmpty}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-slate-50/70 text-slate-500">
                <tr>
                  <th className="px-4 py-2 text-start font-medium">{ar.projects.priceRowName}</th>
                  <th className="px-3 py-2 text-start font-medium">{ar.units.typeLabel}</th>
                  <th className="px-3 py-2 text-start font-medium">{ar.projects.areaFromLabel}</th>
                  <th className="px-3 py-2 text-start font-medium">{ar.projects.priceFromLabel}</th>
                  <th className="px-3 py-2 text-start font-medium">
                    {ar.projects.pricePerSqmLabel}
                  </th>
                  {canManage ? <th className="px-3 py-2" /> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {unitTypes.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-2 font-medium text-slate-800">
                      {row.name}
                      {row.bedrooms !== null ? (
                        <span className="text-[11px] text-slate-400">
                          {' · '}
                          {row.bedrooms} {ar.units.roomsSuffix}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {formatUnitTypeLabel(row.unit_type)}
                    </td>
                    <td className="px-3 py-2 tabular-nums text-slate-600">
                      {row.area_from_sqm ?? '—'}
                      {row.area_to_sqm !== null ? ` - ${row.area_to_sqm}` : ''}
                    </td>
                    <td className="px-3 py-2 tabular-nums font-semibold text-slate-900">
                      {formatMoneyEGP(row.price_from_minor)}
                    </td>
                    <td className="px-3 py-2 tabular-nums text-slate-600">
                      {row.price_per_sqm_minor === null
                        ? '—'
                        : formatMoneyEGP(row.price_per_sqm_minor)}
                    </td>
                    {canManage ? (
                      <td className="px-3 py-2 text-end">
                        <button
                          type="button"
                          aria-label={ar.projects.removeRow}
                          onClick={() =>
                            setDeleteTarget({ table: 'project_unit_types', id: row.id })
                          }
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <TrashIcon />
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="crm-card overflow-hidden rounded-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <h3 className="text-sm font-bold text-slate-900">{ar.projects.paymentPlansTitle}</h3>
          {canManage ? (
            <Button variant="secondary" size="sm" onClick={() => setSheet('plan')}>
              <PlusIcon />
              {ar.projects.addPaymentPlan}
            </Button>
          ) : null}
        </div>
        {plans.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-slate-400">
            {ar.projects.paymentPlansEmpty}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {plans.map((plan) => (
              <li
                key={plan.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900">{plan.name}</p>
                  <p className="text-[11px] text-slate-500">
                    {fillTemplate(ar.projects.planSummary, {
                      down: plan.down_payment_bp / 100,
                      years: plan.years,
                      perYear: plan.installments_per_year,
                    })}
                  </p>
                </div>
                {canManage ? (
                  <button
                    type="button"
                    aria-label={ar.projects.removeRow}
                    onClick={() => setDeleteTarget({ table: 'project_payment_plans', id: plan.id })}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <TrashIcon />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="crm-card overflow-hidden rounded-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{ar.projects.materialsTitle}</h3>
            <p className="text-[11px] text-slate-500">{ar.projects.materialsHint}</p>
          </div>
          {canManage ? (
            <Button variant="secondary" size="sm" onClick={() => setSheet('material')}>
              <PlusIcon />
              {ar.projects.addMaterial}
            </Button>
          ) : null}
        </div>
        {materials.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-slate-400">
            {ar.projects.materialsEmpty}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {materials.map((material) => (
              <li
                key={material.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
              >
                <div className="min-w-0">
                  <a
                    href={material.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-semibold text-blue-700 hover:underline"
                  >
                    {material.title}
                  </a>
                  <p className="text-[11px] text-slate-500">
                    {ar.projects.materialKinds[
                      material.kind as keyof typeof ar.projects.materialKinds
                    ] ?? material.kind}
                  </p>
                </div>
                {canManage ? (
                  <button
                    type="button"
                    aria-label={ar.projects.removeRow}
                    onClick={() => setDeleteTarget({ table: 'project_materials', id: material.id })}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <TrashIcon />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <Sheet
        open={sheet === 'price'}
        onClose={() => setSheet(null)}
        title={ar.projects.addPriceRow}
        footer={
          <>
            <Button variant="secondary" onClick={() => setSheet(null)}>
              {ar.common.cancel}
            </Button>
            <Button onClick={() => void submitPrice()} disabled={addUnitType.isPending}>
              {ar.common.save}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input
            label={ar.projects.priceRowName}
            value={priceName}
            placeholder={ar.projects.priceRowNamePlaceholder}
            onChange={(event) => setPriceName(event.target.value)}
          />
          <SearchableSelect
            label={ar.units.typeLabel}
            value={priceType}
            onChange={setPriceType}
            options={UNIT_TYPE_OPTIONS}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label={ar.projects.bedroomsLabel}
              value={bedrooms}
              inputMode="numeric"
              onChange={(event) => setBedrooms(event.target.value)}
            />
            <Input
              label={ar.projects.areaFromLabel}
              value={areaFrom}
              inputMode="decimal"
              onChange={(event) => setAreaFrom(event.target.value)}
            />
            <Input
              label={ar.projects.areaToLabel}
              value={areaTo}
              inputMode="decimal"
              onChange={(event) => setAreaTo(event.target.value)}
            />
            <Input
              label={ar.projects.priceFromLabel}
              value={priceFrom}
              inputMode="decimal"
              suffix="ج.م."
              onChange={(event) => setPriceFrom(event.target.value)}
            />
            <Input
              label={ar.projects.pricePerSqmLabel}
              value={pricePerSqm}
              inputMode="decimal"
              suffix="ج.م."
              onChange={(event) => setPricePerSqm(event.target.value)}
            />
          </div>
          {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}
        </div>
      </Sheet>

      <Sheet
        open={sheet === 'plan'}
        onClose={() => setSheet(null)}
        title={ar.projects.addPaymentPlan}
        footer={
          <>
            <Button variant="secondary" onClick={() => setSheet(null)}>
              {ar.common.cancel}
            </Button>
            <Button onClick={() => void submitPlan()} disabled={addPlan.isPending}>
              {ar.common.save}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input
            label={ar.projects.planNameLabel}
            value={planName}
            onChange={(event) => setPlanName(event.target.value)}
          />
          <div className="grid grid-cols-3 gap-3">
            <Input
              label={ar.projects.downPaymentLabel}
              value={downPayment}
              inputMode="decimal"
              suffix="%"
              onChange={(event) => setDownPayment(event.target.value)}
            />
            <Input
              label={ar.projects.yearsLabel}
              value={years}
              inputMode="numeric"
              onChange={(event) => setYears(event.target.value)}
            />
            <Input
              label={ar.projects.installmentsPerYearLabel}
              value={perYear}
              inputMode="numeric"
              onChange={(event) => setPerYear(event.target.value)}
            />
          </div>
          {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}
        </div>
      </Sheet>

      <Sheet
        open={sheet === 'material'}
        onClose={() => setSheet(null)}
        title={ar.projects.addMaterial}
        footer={
          <>
            <Button variant="secondary" onClick={() => setSheet(null)}>
              {ar.common.cancel}
            </Button>
            <Button onClick={() => void submitMaterial()} disabled={addMaterial.isPending}>
              {ar.common.save}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input
            label={ar.projects.materialTitleLabel}
            value={materialTitle}
            onChange={(event) => setMaterialTitle(event.target.value)}
          />
          <SearchableSelect
            label={ar.projects.materialKindLabel}
            value={materialKind}
            onChange={setMaterialKind}
            options={MATERIAL_KIND_OPTIONS}
          />
          <Input
            label={ar.projects.materialUrlLabel}
            value={materialUrl}
            inputMode="url"
            placeholder="https://"
            onChange={(event) => setMaterialUrl(event.target.value)}
          />
          {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}
        </div>
      </Sheet>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={ar.projects.confirmRemoveTitle}
        message={ar.projects.confirmRemoveMessage}
        confirmLabel={ar.projects.removeRow}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
