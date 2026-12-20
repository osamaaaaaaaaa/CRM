import { useEffect, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { formatMoneyEGP } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { useCreateActivityMutation } from '../../features/activities/mutations';
import {
  useDeleteMatchCriteriaMutation,
  useSaveMatchCriteriaMutation,
} from '../../features/matching/queries';
import { useMatchSummary } from '../../features/matching/summary';
import type { MatchRecordKind, UnitMatch } from '../../features/matching/types';
import { useProjectsQuery } from '../../features/projects/queries';
import { formatUnitStatusLabel, formatUnitTypeLabel } from '../../lib/options';
import { buildWhatsAppLink } from '../../features/whatsapp/link';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { SearchableSelect } from '../ui/SearchableSelect';
import { useToast } from '../ui/useToast';
import { CloseIcon, SparkleIcon } from '../ui/Icons';

interface MatchPanelProps {
  kind: MatchRecordKind;
  recordId: string;
  customerName: string;
  phones: Array<string | null | undefined>;
  leadId: string | null;
  dealId: string | null;
  contactId: string | null;
  companyId: string | null;
}

interface CriteriaForm {
  projectId: string;
  district: string;
  budgetFromEgp: string;
  budgetToEgp: string;
  rooms: string;
  unitType: string;
}

const EMPTY_FORM: CriteriaForm = {
  projectId: '',
  district: '',
  budgetFromEgp: '',
  budgetToEgp: '',
  rooms: '',
  unitType: '',
};

function parseEgp(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100);
}

function parseRooms(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < 0) return null;
  return parsed;
}

/**
 * The criteria and the ranked units, without the frame around them: the same body sits
 * in the inline card a deal and a contact still use, and in the sheet a lead opens from
 * its action row.
 */
function MatchPanelBody(props: MatchPanelProps) {
  const { kind, recordId, customerName, phones } = props;
  const navigate = useNavigate();
  const { notify } = useToast();

  const summary = useMatchSummary(kind, recordId);
  const projectsQuery = useProjectsQuery();
  const saveCriteria = useSaveMatchCriteriaMutation(kind, recordId);
  const deleteCriteria = useDeleteMatchCriteriaMutation();
  const createActivity = useCreateActivityMutation();

  const [form, setForm] = useState<CriteriaForm>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  const saved = summary.saved;
  const matches = summary.matches;
  const hasCriteria = summary.hasCriteria;

  // Seed the editor from the saved row the first time it arrives, and again whenever
  // a different row comes back. Adjusting state during render (rather than in an
  // effect) keeps the fields and the record from flashing out of step for a frame.
  const [seededFrom, setSeededFrom] = useState<string | null>(null);
  const savedKey = saved ? `${saved.id}:${saved.updated_at}` : null;
  if (savedKey !== seededFrom) {
    setSeededFrom(savedKey);
    setForm(
      saved
        ? {
            projectId: saved.project_id ?? '',
            district: saved.district ?? '',
            budgetFromEgp:
              saved.budget_from_minor === null ? '' : String(saved.budget_from_minor / 100),
            budgetToEgp: saved.budget_to_minor === null ? '' : String(saved.budget_to_minor / 100),
            rooms: saved.rooms === null ? '' : String(saved.rooms),
            unitType: saved.unit_type ?? '',
          }
        : EMPTY_FORM
    );
  }

  const projects = useMemo(() => projectsQuery.data ?? [], [projectsQuery.data]);
  const projectName = useMemo(() => {
    const map = new Map<string, string>();
    for (const project of projects) map.set(project.id, project.name);
    return map;
  }, [projects]);

  async function handleSave() {
    setFormError(null);
    const empty =
      form.projectId === '' &&
      form.district.trim() === '' &&
      form.budgetFromEgp.trim() === '' &&
      form.budgetToEgp.trim() === '' &&
      form.rooms.trim() === '' &&
      form.unitType === '';
    if (empty) {
      setFormError(ar.matching.errorNoCriteria);
      return;
    }
    const from = parseEgp(form.budgetFromEgp);
    const to = parseEgp(form.budgetToEgp);
    if (form.budgetFromEgp.trim() !== '' && from === null) {
      setFormError(ar.matching.errorSave);
      return;
    }
    if (form.budgetToEgp.trim() !== '' && to === null) {
      setFormError(ar.matching.errorSave);
      return;
    }
    if (from !== null && to !== null && from > to) {
      setFormError(ar.matching.errorSave);
      return;
    }
    try {
      await saveCriteria.mutateAsync({
        projectId: form.projectId === '' ? null : form.projectId,
        district: form.district.trim() === '' ? null : form.district.trim(),
        budgetFromMinor: from,
        budgetToMinor: to,
        rooms: parseRooms(form.rooms),
        unitType: form.unitType === '' ? null : form.unitType,
        note: saved?.note ?? null,
      });
      notify(ar.matching.savedToast);
    } catch {
      setFormError(ar.matching.errorSave);
    }
  }

  async function handleClear() {
    if (!saved) return;
    try {
      await deleteCriteria.mutateAsync(saved.id);
      setForm(EMPTY_FORM);
      notify(ar.matching.clearedToast);
    } catch {
      setFormError(ar.matching.errorClear);
    }
  }

  function offerMessage(match: UnitMatch): string {
    return fillTemplate(ar.matching.offerMessage, {
      name: customerName,
      project: match.unit.projectName ?? '—',
      unit: match.unit.code,
      area: match.unit.areaSqm === null ? '—' : String(match.unit.areaSqm),
      price: formatMoneyEGP(match.unit.priceMinor),
    });
  }

  async function sendOffer(match: UnitMatch) {
    const message = offerMessage(match);
    const link = buildWhatsAppLink({ phones, message });
    if (!link.ok) {
      notify(ar.whatsapp.reasons[link.reason]);
      return;
    }
    window.open(link.url, '_blank', 'noreferrer');
    notify(ar.matching.toastOfferOpened);
    try {
      await createActivity.mutateAsync({
        kind: 'whatsapp',
        subject: fillTemplate(ar.whatsapp.activitySubject, { name: customerName }).slice(0, 200),
        description: message,
        priority: 'medium',
        due_at: null,
        completed_at: new Date().toISOString(),
        lead_id: props.leadId,
        deal_id: props.dealId,
        contact_id: props.contactId,
        company_id: props.companyId,
      });
    } catch {
      notify(ar.whatsapp.toastLogFailed);
    }
  }

  function createQuotation(match: UnitMatch) {
    const params = new URLSearchParams({ unitId: match.unit.id });
    if (props.leadId) params.set('leadId', props.leadId);
    if (props.dealId) params.set('dealId', props.dealId);
    if (props.contactId) params.set('contactId', props.contactId);
    if (props.companyId) params.set('companyId', props.companyId);
    navigate(`/quotations/new?${params.toString()}`);
  }

  const projectOptions = [
    { value: '', label: ar.matching.anyProject },
    ...projects.map((project) => ({ value: project.id, label: project.name })),
  ];
  const typeOptions = [
    { value: '', label: ar.matching.anyType },
    ...Object.entries(ar.units.types).map(([value, label]) => ({ value, label })),
  ];

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-lg border border-slate-200/80 bg-slate-50/60 p-3">
        <p className="text-xs font-bold text-slate-500">{ar.matching.criteriaTitle}</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <SearchableSelect
            label={ar.matching.projectLabel}
            value={form.projectId}
            onChange={(value) => setForm((current) => ({ ...current, projectId: value }))}
            options={projectOptions}
            size="sm"
          />
          <SearchableSelect
            label={ar.matching.unitTypeLabel}
            value={form.unitType}
            onChange={(value) => setForm((current) => ({ ...current, unitType: value }))}
            options={typeOptions}
            size="sm"
          />
          <Input
            label={ar.matching.districtLabel}
            placeholder={ar.matching.districtPlaceholder}
            value={form.district}
            onChange={(event) =>
              setForm((current) => ({ ...current, district: event.target.value }))
            }
          />
          <Input
            label={ar.matching.budgetFromLabel}
            type="number"
            inputMode="numeric"
            value={form.budgetFromEgp}
            onChange={(event) =>
              setForm((current) => ({ ...current, budgetFromEgp: event.target.value }))
            }
          />
          <Input
            label={ar.matching.budgetToLabel}
            type="number"
            inputMode="numeric"
            value={form.budgetToEgp}
            onChange={(event) =>
              setForm((current) => ({ ...current, budgetToEgp: event.target.value }))
            }
          />
          <Input
            label={ar.matching.roomsLabel}
            type="number"
            inputMode="numeric"
            value={form.rooms}
            onChange={(event) => setForm((current) => ({ ...current, rooms: event.target.value }))}
          />
        </div>
        {formError ? <p className="text-xs font-medium text-rose-600">{formError}</p> : null}
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={saveCriteria.isPending} onClick={() => void handleSave()}>
            {ar.matching.saveButton}
          </Button>
          {saved ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={deleteCriteria.isPending}
              onClick={() => void handleClear()}
            >
              {ar.matching.clearButton}
            </Button>
          ) : null}
        </div>
      </div>

      {!hasCriteria ? (
        <p className="text-xs leading-relaxed text-slate-500">{ar.matching.emptyCriteria}</p>
      ) : matches.length === 0 ? (
        <p className="text-xs leading-relaxed text-slate-500">{ar.matching.noMatches}</p>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-500">{ar.matching.resultsTitle}</p>
            <span className="inline-flex items-center rounded-md border border-blue-100 bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700">
              {fillTemplate(ar.matching.resultsCount, { count: matches.length })}
            </span>
          </div>
          <ul className="space-y-2">
            {matches.map((match) => (
              <li
                key={match.unit.id}
                className="min-w-0 space-y-2 rounded-lg border border-slate-200/80 bg-white p-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <p className="break-words text-xs font-semibold text-slate-900">
                      {fillTemplate(ar.matching.unitLine, {
                        code: match.unit.code,
                        type: formatUnitTypeLabel(match.unit.unitType),
                        rooms:
                          match.unit.bedrooms === null
                            ? ar.matching.roomsUnknown
                            : String(match.unit.bedrooms),
                        area: match.unit.areaSqm === null ? '—' : String(match.unit.areaSqm),
                      })}
                    </p>
                    <p className="break-words text-xs text-slate-500">
                      {fillTemplate(ar.matching.projectValue, {
                        name: projectName.get(match.unit.projectId) ?? '—',
                      })}
                    </p>
                  </div>
                  <p className="whitespace-nowrap text-sm font-bold tabular-nums text-blue-600">
                    {formatMoneyEGP(match.unit.priceMinor)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs font-medium text-slate-600">
                    {formatUnitStatusLabel(match.unit.status)}
                  </span>
                  {match.reasons.map((reason) => (
                    <span
                      key={reason}
                      className="inline-flex items-center rounded border border-emerald-100 bg-emerald-50 px-1.5 py-0.5 text-xs font-medium text-emerald-700"
                    >
                      {ar.matching.reasons[reason]}
                    </span>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" onClick={() => void sendOffer(match)}>
                    {ar.matching.whatsappAction}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => createQuotation(match)}>
                    {ar.matching.quotationAction}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * «مطابقة تلقائية» as a card on a deal or a contact.
 *
 * The rep writes what the customer asked for once. The panel keeps it on the record,
 * ranks the units on the tenant's availability against it, and says why each one
 * matched. A lead opens the same body in `MatchSheet` from its action row instead.
 */
export function MatchPanel(props: MatchPanelProps) {
  const summary = useMatchSummary(props.kind, props.recordId);

  return (
    <section className="crm-card animate-card-rise space-y-4 rounded-xl p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-600">
            <SparkleIcon className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900">{ar.matching.title}</h3>
            <p className="text-xs text-slate-500">{ar.matching.hint}</p>
          </div>
        </div>
        {summary.hasCriteria ? (
          <span className="inline-flex items-center rounded-md border border-blue-100 bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700">
            {fillTemplate(ar.matching.resultsCount, { count: summary.count })}
          </span>
        ) : null}
      </div>

      <MatchPanelBody {...props} />
    </section>
  );
}

interface MatchSheetProps extends MatchPanelProps {
  open: boolean;
  onClose: () => void;
}

/**
 * The same criteria and results as a sheet over the record: it opens from one button in
 * the lead's action row, so the record underneath is not pushed down by a form nobody
 * asked to see yet.
 */
export function MatchSheet({ open, onClose, ...props }: MatchSheetProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  // Rendered on the body: the page wrapper animates with a transform, and a transformed
  // ancestor would pin `fixed` to the page content instead of the screen.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="animate-popover-in flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:max-h-[85vh] sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-start gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-600">
              <SparkleIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 id={titleId} className="text-sm font-bold text-slate-900">
                {ar.matching.title}
              </h2>
              <p className="text-xs text-slate-500">{ar.matching.hint}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={ar.matching.closeButton}
            title={ar.matching.closeButton}
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-blue-500/30 focus-visible:outline-none"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          <MatchPanelBody {...props} />
        </div>
      </div>
    </div>,
    document.body
  );
}
