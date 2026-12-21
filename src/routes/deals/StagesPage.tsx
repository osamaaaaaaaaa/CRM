import { useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { STAGE_COLOR_OPTIONS } from '../../lib/options';
import { useStagesQuery } from '../../features/deals/queries';
import {
  useCreateStageMutation,
  useDeleteStageMutation,
  useUpdateStageMutation,
} from '../../features/deals/mutations';
import { getStageDotClass } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Input } from '../../components/ui/Input';
import { SearchableSelect, type SelectOption } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { ArrowBackIcon, PlusIcon, TrashIcon } from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

const STAGE_TYPE_OPTIONS: SelectOption[] = [
  { value: 'open', label: t.deals.stageTypeOpen },
  { value: 'won', label: t.deals.stageTypeWon },
  { value: 'lost', label: t.deals.stageTypeLost },
];

export function StagesPage() {
  const { notify } = useToast();
  const stagesQuery = useStagesQuery();
  const createStage = useCreateStageMutation();
  const updateStage = useUpdateStageMutation();
  const deleteStage = useDeleteStageMutation();

  const [newName, setNewName] = useState('');
  const [newProb, setNewProb] = useState('50');
  const [newPos, setNewPos] = useState('35');
  const [newColor, setNewColor] = useState('teal');
  const [newType, setNewType] = useState('open');
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  if (stagesQuery.isLoading) return <LoadingState />;
  if (stagesQuery.isError) {
    if (isPermissionError(stagesQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(stagesQuery.error)}
        onRetry={() => void stagesQuery.refetch()}
      />
    );
  }

  const stages = stagesQuery.data ?? [];

  async function handleAddStage(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setServerError(null);
    const prob = Math.min(Math.max(Number(newProb) || 0, 0), 100);
    const pos = Number(newPos) || 10;

    try {
      await createStage.mutateAsync({
        name: newName.trim(),
        probability: prob,
        position: pos,
        color: newColor,
        is_won: newType === 'won',
        is_lost: newType === 'lost',
      });
      setNewName('');
      notify(t.common.toastCreated);
    } catch (error) {
      setServerError(mapErrorToArabic(error, 'save'));
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTargetId) return;
    setServerError(null);
    try {
      await deleteStage.mutateAsync(deleteTargetId);
      setDeleteTargetId(null);
      notify(t.common.toastDeleted);
    } catch (error) {
      setServerError(mapErrorToArabic(error, 'save'));
      setDeleteTargetId(null);
    }
  }

  return (
    <section className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/deals"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{t.deals.backToDeals}</span>
        </Link>
        <h2 className="text-base font-bold text-slate-900">{t.deals.stagesPageTitle}</h2>
      </div>

      {serverError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {serverError}
        </div>
      ) : null}

      <div className="crm-card animate-card-rise rounded-xl divide-y divide-slate-100">
        {stages.map((st) => {
          const currentType = st.is_won ? 'won' : st.is_lost ? 'lost' : 'open';
          return (
            <div
              key={st.id}
              className="p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center hover:bg-slate-50/60 transition-colors"
            >
              <div className="sm:col-span-4 flex items-center gap-2.5">
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${getStageDotClass(st.color)}`}
                />
                <span className="text-sm font-semibold text-slate-900">{st.name}</span>
              </div>
              <div className="sm:col-span-3">
                <SearchableSelect
                  size="sm"
                  value={st.color}
                  options={STAGE_COLOR_OPTIONS}
                  onChange={(nextColor) => {
                    updateStage.mutate({ id: st.id, patch: { color: nextColor } });
                    notify(t.common.toastSaved);
                  }}
                />
              </div>
              <div className="sm:col-span-3">
                <SearchableSelect
                  size="sm"
                  value={currentType}
                  options={STAGE_TYPE_OPTIONS}
                  onChange={(nextType) => {
                    updateStage.mutate({
                      id: st.id,
                      patch: {
                        is_won: nextType === 'won',
                        is_lost: nextType === 'lost',
                        probability:
                          nextType === 'won' ? 100 : nextType === 'lost' ? 0 : st.probability,
                      },
                    });
                    notify(t.common.toastSaved);
                  }}
                />
              </div>
              <div className="sm:col-span-2 flex items-center justify-end gap-2">
                <span className="text-xs font-semibold text-slate-500 tabular-nums">
                  {st.probability}%
                </span>
                <button
                  type="button"
                  title={t.common.delete}
                  onClick={() => setDeleteTargetId(st.id)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                >
                  <TrashIcon />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <form
        onSubmit={(e) => void handleAddStage(e)}
        className="crm-card animate-card-rise stagger-2 rounded-xl p-6 space-y-4"
      >
        <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
          {t.deals.addStageTitle}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <Input
            label={t.deals.stageNameLabel}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <Input
            label={t.deals.stageProbabilityLabel}
            type="number"
            dir="ltr"
            min="0"
            max="100"
            suffix={t.common.percentUnit}
            value={newProb}
            onChange={(e) => setNewProb(e.target.value)}
          />
          <Input
            label={t.deals.stagePositionLabel}
            type="number"
            dir="ltr"
            value={newPos}
            onChange={(e) => setNewPos(e.target.value)}
          />
          <SearchableSelect
            label={t.deals.stageColorLabel}
            value={newColor}
            onChange={setNewColor}
            options={STAGE_COLOR_OPTIONS}
          />
          <SearchableSelect
            label={t.deals.stageTypeLabel}
            value={newType}
            onChange={setNewType}
            options={STAGE_TYPE_OPTIONS}
          />
        </div>
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={createStage.isPending}>
            <PlusIcon />
            {t.deals.addStageButton}
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        title={t.deals.deleteStageConfirmTitle}
        message={t.deals.deleteStageConfirmMessage}
        isPending={deleteStage.isPending}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTargetId(null)}
      />
    </section>
  );
}
