import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { t } from '../../i18n';
import { fillTemplate } from '../../lib/template';
import { formatMoneyEGP } from '../../lib/format';
import { Button } from '../../components/ui/Button';
import { SearchableSelect, type SelectOption } from '../../components/ui/SearchableSelect';
import { ArrowBackIcon, UploadIcon } from '../../components/ui/Icons';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/StateView';
import { listExistingLeadKeys, runImport } from '../../features/leads/import/api';
import {
  buildDuplicateIndex,
  buildMappedRows,
  detectHeaderRowIndex,
  flagDuplicates,
  guessMapping,
  hasBlockingIssue,
  isDuplicateRow,
  isImportableRow,
  reviewMapping,
} from '../../features/leads/import/mapping';
import {
  ImportFileError,
  parseImportFile,
  type ImportFileErrorCode,
} from '../../features/leads/import/parseFile';
import { LEAD_IMPORT_FIELDS } from '../../features/leads/import/types';
import { useCustomFieldsQuery } from '../../features/customFields/queries';
import { fieldsForEntity } from '../../features/customFields/validate';
import type {
  ColumnMapping,
  ColumnTarget,
  LeadField,
  ImportFailure,
  ImportSummary,
  MappedLeadRow,
  RowIssueCode,
} from '../../features/leads/import/types';
import { leadsKeys } from '../../features/leads/queries';

const FIELD_OPTIONS: SelectOption[] = [
  { value: 'name', label: t.leads.nameLabel },
  { value: 'phone', label: t.leads.phoneLabel },
  { value: 'email', label: t.leads.emailLabel },
  { value: 'company', label: t.leads.companyNameLabel },
  { value: 'source', label: t.leads.sourceLabel },
  { value: 'value', label: t.leads.expectedAmountLabel },
  { value: 'whatsapp', label: t.leads.whatsappLabel },
  { value: 'campaign', label: t.leads.campaignLabel },
  { value: 'heat', label: t.leads.heatLabel },
  { value: 'purpose', label: t.leads.purposeLabel },
  { value: 'developer', label: t.leads.interestedDeveloperLabel },
  { value: 'city', label: t.leads.cityLabel },
  { value: 'notes', label: t.leads.notesLabel },
];

const ISSUE_LABELS: Record<RowIssueCode, string> = {
  missing_name: t.leadsImport.issues.missing_name,
  missing_contact: t.leadsImport.issues.missing_contact,
  invalid_phone: t.leadsImport.issues.invalid_phone,
  invalid_email: t.leadsImport.issues.invalid_email,
  invalid_value: t.leadsImport.issues.invalid_value,
  name_too_long: t.leadsImport.issues.name_too_long,
  duplicate_existing: t.leadsImport.issues.duplicate_existing,
  duplicate_file: t.leadsImport.issues.duplicate_file,
  custom_required: t.leadsImport.issues.custom_required,
  custom_invalid: t.leadsImport.issues.custom_invalid,
};

const FILE_ERROR_LABELS: Record<ImportFileErrorCode, string> = {
  unsupported_type: t.leadsImport.errorUnsupported,
  empty_file: t.leadsImport.errorEmpty,
  too_large: t.leadsImport.errorTooLarge,
  too_many_rows: t.leadsImport.errorTooManyRows,
  unreadable: t.leadsImport.errorUnreadable,
};

type Step = 'upload' | 'mapping' | 'preview' | 'done';

const PREVIEW_ROW_LIMIT = 20;

function StatusChips({ row }: { row: MappedLeadRow }) {
  const blocking = row.issues.filter((issue) => !isDuplicateIssue(issue));
  const duplicate = row.issues.filter((issue) => isDuplicateIssue(issue));

  return (
    <div className="flex flex-wrap items-center gap-1">
      {blocking.length === 0 && duplicate.length === 0 ? (
        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
          {t.leadsImport.statusOk}
        </span>
      ) : null}
      {blocking.map((issue) => (
        <span
          key={issue}
          className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700"
        >
          {ISSUE_LABELS[issue]}
        </span>
      ))}
      {duplicate.map((issue) => (
        <span
          key={issue}
          className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700"
        >
          {ISSUE_LABELS[issue]}
        </span>
      ))}
    </div>
  );
}

function isLeadField(value: string): value is LeadField {
  return (LEAD_IMPORT_FIELDS as readonly string[]).includes(value);
}

/** A column target is a built-in field or `cf:<custom field id>`. */
function isColumnTarget(value: string): value is ColumnTarget {
  return value === '' || isLeadField(value) || value.startsWith('cf:');
}

function isDuplicateIssue(issue: RowIssueCode): boolean {
  return issue === 'duplicate_existing' || issue === 'duplicate_file';
}

function StepPill({ label, active, done }: { label: string; active: boolean; done: boolean }) {
  return (
    <span
      className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${
        active
          ? 'border-blue-200 bg-blue-50 text-blue-700'
          : done
            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
            : 'border-slate-200 bg-white text-slate-500'
      }`}
    >
      {label}
    </span>
  );
}

export function LeadsImportPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [step, setStep] = useState<Step>('upload');
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<string[][]>([]);
  const [headerRowIndex, setHeaderRowIndex] = useState(0);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [fileError, setFileError] = useState<ImportFileErrorCode | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const customFieldsQuery = useCustomFieldsQuery();
  const customFields = useMemo(
    () => fieldsForEntity(customFieldsQuery.data ?? [], 'lead'),
    [customFieldsQuery.data]
  );
  const fieldOptions = useMemo<SelectOption[]>(
    () => [
      ...FIELD_OPTIONS,
      ...customFields.map((field) => ({ value: `cf:${field.id}`, label: field.label })),
    ],
    [customFields]
  );

  const existingLeadsQuery = useQuery({
    queryKey: [...leadsKeys.all, 'import-keys'],
    queryFn: listExistingLeadKeys,
  });

  const headerRow = useMemo(() => rows[headerRowIndex] ?? [], [rows, headerRowIndex]);
  const review = useMemo(
    () => reviewMapping(headerRow, mapping, customFields),
    [headerRow, mapping, customFields]
  );

  const duplicateIndex = useMemo(
    () => buildDuplicateIndex(existingLeadsQuery.data ?? []),
    [existingLeadsQuery.data]
  );

  const mappedRows = useMemo(
    () =>
      flagDuplicates(buildMappedRows(rows, headerRowIndex, mapping, customFields), duplicateIndex),
    [rows, headerRowIndex, mapping, customFields, duplicateIndex]
  );

  const previewRows = mappedRows.slice(0, PREVIEW_ROW_LIMIT);
  const importableRows = mappedRows.filter(isImportableRow);
  const duplicateRows = mappedRows.filter(isDuplicateRow);
  const invalidRows = mappedRows.filter(hasBlockingIssue);

  const dataRowCount = useMemo(() => {
    let count = 0;
    for (let index = headerRowIndex + 1; index < rows.length; index += 1) {
      const row = rows[index];
      if (row && row.some((cell) => cell.trim() !== '')) count += 1;
    }
    return count;
  }, [rows, headerRowIndex]);

  function resetAll() {
    setStep('upload');
    setFileName('');
    setRows([]);
    setHeaderRowIndex(0);
    setMapping({});
    setFileError(null);
    setSummary(null);
    setImportError(null);
    setProgress({ done: 0, total: 0 });
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleFile(file: File) {
    setFileError(null);
    setSummary(null);
    setImportError(null);
    setIsParsing(true);

    try {
      const sheet = await parseImportFile(file);
      const detectedHeader = detectHeaderRowIndex(sheet.rows);
      setFileName(file.name);
      setRows(sheet.rows);
      setHeaderRowIndex(detectedHeader);
      setMapping(guessMapping(sheet.rows[detectedHeader] ?? [], customFields));
      setStep('mapping');
    } catch (error) {
      setFileError(error instanceof ImportFileError ? error.code : 'unreadable');
      setStep('upload');
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function startImport() {
    setIsImporting(true);
    setImportError(null);

    try {
      // Refresh the dedupe set right before writing so a lead added in another
      // tab since the preview is not imported twice.
      const freshKeys = await listExistingLeadKeys();
      const freshIndex = buildDuplicateIndex(freshKeys);
      const freshRows = flagDuplicates(
        buildMappedRows(rows, headerRowIndex, mapping, customFields),
        freshIndex
      );

      const validationFailures: ImportFailure[] = freshRows.filter(hasBlockingIssue).map((row) => {
        const firstIssue = row.issues.find((issue) => !isDuplicateIssue(issue));
        return {
          lineNumber: row.lineNumber,
          reason: firstIssue ? ISSUE_LABELS[firstIssue] : t.leadsImport.invalidLabel,
        };
      });

      const toSend = freshRows.filter(isImportableRow);
      const skippedDuplicates = freshRows.filter(isDuplicateRow).length;

      setProgress({ done: 0, total: toSend.length });

      const result = await runImport(toSend, customFields, (done, total) =>
        setProgress({ done, total })
      );

      setSummary({
        imported: result.imported,
        skippedDuplicates,
        failed: [...validationFailures, ...result.failed],
        warnings: result.warnings,
      });
      setStep('done');
      await queryClient.invalidateQueries({ queryKey: leadsKeys.all });
    } catch {
      setImportError(t.leadsImport.errorImport);
    } finally {
      setIsImporting(false);
    }
  }

  return (
    <section className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/leads"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs transition-colors hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{t.leadsImport.backToLeads}</span>
        </Link>
        <div>
          <h2 className="text-base font-bold text-slate-900">{t.leadsImport.title}</h2>
          <p className="text-xs text-slate-500">{t.leadsImport.subtitle}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <StepPill
          label={t.leadsImport.stepUpload}
          active={step === 'upload'}
          done={step !== 'upload'}
        />
        <StepPill
          label={t.leadsImport.stepMapping}
          active={step === 'mapping'}
          done={step === 'preview' || step === 'done'}
        />
        <StepPill
          label={t.leadsImport.stepPreview}
          active={step === 'preview' || step === 'done'}
          done={false}
        />
      </div>

      {isParsing ? <LoadingState /> : null}

      {step === 'upload' && !isParsing ? (
        <div className="crm-card animate-card-rise space-y-4 rounded-xl p-6">
          <div
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const dropped = event.dataTransfer.files?.[0];
              if (dropped) void handleFile(dropped);
            }}
            className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600">
              <UploadIcon className="h-5 w-5" />
            </span>
            <p className="text-sm font-semibold text-slate-900">{t.leadsImport.uploadTitle}</p>
            <p className="max-w-md text-xs leading-relaxed text-slate-500">
              {t.leadsImport.uploadHint}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(event) => {
                const picked = event.target.files?.[0];
                if (picked) void handleFile(picked);
              }}
            />
            <Button onClick={() => fileInputRef.current?.click()}>
              <UploadIcon className="h-3.5 w-3.5" />
              {t.leadsImport.chooseFileButton}
            </Button>
          </div>

          {fileError ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3">
              <p className="text-xs font-semibold text-rose-700">{t.leadsImport.errorTitle}</p>
              <p className="text-xs text-rose-600">{FILE_ERROR_LABELS[fileError]}</p>
            </div>
          ) : null}
        </div>
      ) : null}

      {step === 'mapping' && !isParsing ? (
        <div className="crm-card animate-card-rise space-y-4 rounded-xl p-6">
          <div className="space-y-1">
            <p className="text-sm font-bold text-slate-900">{t.leadsImport.mappingTitle}</p>
            <p className="text-xs text-slate-500">
              {fillTemplate(t.leadsImport.fileSummary, { file: fileName, count: dataRowCount })} ·{' '}
              {fillTemplate(t.leadsImport.headerSummary, { row: headerRowIndex + 1 })}
            </p>
            <p className="text-xs text-slate-500">{t.leadsImport.mappingHint}</p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {headerRow.map((cell, columnIndex) => (
              <div
                key={columnIndex}
                className="rounded-lg border border-slate-200 bg-slate-50/50 p-3"
              >
                <p className="mb-1.5 truncate text-xs font-semibold text-slate-700">
                  {fillTemplate(t.leadsImport.columnHeaderLabel, {
                    index: columnIndex + 1,
                    name: cell.trim() || t.leadsImport.columnFallback,
                  })}
                </p>
                <SearchableSelect
                  size="sm"
                  value={mapping[columnIndex] ?? ''}
                  onChange={(next) =>
                    setMapping((prev) => ({
                      ...prev,
                      [columnIndex]: isColumnTarget(next) ? next : '',
                    }))
                  }
                  options={[{ value: '', label: t.leadsImport.ignoreColumn }, ...fieldOptions]}
                />
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            {review.unmappedColumns.length > 0 ? (
              <p className="text-xs text-amber-700">
                {fillTemplate(t.leadsImport.unmappedNotice, {
                  count: review.unmappedColumns.length,
                })}
              </p>
            ) : null}
            {review.missingName ? (
              <p className="text-xs font-semibold text-rose-600">
                {t.leadsImport.missingNameNotice}
              </p>
            ) : null}
            {review.missingContact ? (
              <p className="text-xs font-semibold text-rose-600">
                {t.leadsImport.missingContactNotice}
              </p>
            ) : null}
            {review.duplicateFields.length > 0 ? (
              <p className="text-xs font-semibold text-rose-600">
                {t.leadsImport.duplicateFieldNotice}
              </p>
            ) : null}
            {customFields.length > 0 ? (
              <p className="text-xs text-slate-500">{t.leadsImport.customMappingHint}</p>
            ) : null}
            {review.missingRequiredCustom.length > 0 ? (
              <p className="text-xs font-semibold text-rose-600">
                {fillTemplate(t.leadsImport.customRequiredMissing, {
                  field: review.missingRequiredCustom.join(t.common.listSeparator),
                })}
              </p>
            ) : null}
          </div>

          {dataRowCount === 0 ? <EmptyState message={t.leadsImport.noDataRows} /> : null}

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={resetAll}>
              {t.leadsImport.cancelButton}
            </Button>
            <Button
              disabled={
                review.missingName ||
                review.missingContact ||
                review.duplicateFields.length > 0 ||
                review.missingRequiredCustom.length > 0 ||
                dataRowCount === 0
              }
              onClick={() => setStep('preview')}
            >
              {t.leadsImport.previewButton}
            </Button>
          </div>
        </div>
      ) : null}

      {step === 'preview' && !isParsing ? (
        existingLeadsQuery.isLoading ? (
          <LoadingState />
        ) : existingLeadsQuery.isError ? (
          <ErrorState
            message={t.leadsImport.errorExisting}
            onRetry={() => void existingLeadsQuery.refetch()}
          />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="crm-card rounded-xl p-4">
                <p className="text-xs font-medium text-slate-500">{t.leadsImport.readyLabel}</p>
                <p className="text-xl font-bold text-emerald-600">{importableRows.length}</p>
              </div>
              <div className="crm-card rounded-xl p-4">
                <p className="text-xs font-medium text-slate-500">{t.leadsImport.duplicateLabel}</p>
                <p className="text-xl font-bold text-amber-600">{duplicateRows.length}</p>
              </div>
              <div className="crm-card rounded-xl p-4">
                <p className="text-xs font-medium text-slate-500">{t.leadsImport.invalidLabel}</p>
                <p className="text-xl font-bold text-rose-600">{invalidRows.length}</p>
              </div>
            </div>

            <div className="crm-card animate-card-rise space-y-3 rounded-xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-slate-900">
                  {fillTemplate(t.leadsImport.previewTitle, {
                    shown: previewRows.length,
                    total: mappedRows.length,
                  })}
                </p>
                <p className="text-xs text-slate-500">{t.leadsImport.previewHint}</p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-semibold text-start">
                        {t.leadsImport.rowColumn}
                      </th>
                      <th className="px-3 py-2 font-semibold text-start">
                        {t.leadsImport.statusColumn}
                      </th>
                      <th className="px-3 py-2 font-semibold text-start">{t.leads.nameLabel}</th>
                      <th className="px-3 py-2 font-semibold text-start">{t.leads.phoneLabel}</th>
                      <th className="px-3 py-2 font-semibold text-start">{t.leads.emailLabel}</th>
                      <th className="px-3 py-2 font-semibold text-start">
                        {t.leads.companyNameLabel}
                      </th>
                      <th className="px-3 py-2 font-semibold text-start">
                        {t.leads.expectedAmountLabel}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewRows.map((row) => (
                      <tr key={row.lineNumber} className="hover:bg-blue-50/30">
                        <td className="px-3 py-2 text-xs tabular-nums text-slate-400">
                          {row.lineNumber}
                        </td>
                        <td className="px-3 py-2">
                          <StatusChips row={row} />
                        </td>
                        <td className="px-3 py-2 text-xs font-semibold text-slate-800">
                          {row.name || '—'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-700">
                          <span dir="ltr">{row.phone ?? '—'}</span>
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-700">
                          <span dir="ltr">{row.email ?? '—'}</span>
                        </td>
                        <td
                          className="max-w-[180px] truncate px-3 py-2 text-xs text-slate-600"
                          title={row.companyName ?? undefined}
                        >
                          {row.companyName ?? '—'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-xs font-semibold tabular-nums text-slate-800">
                          {row.amountMinor === null ? '—' : formatMoneyEGP(row.amountMinor)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {importError ? (
                <p className="text-xs font-semibold text-rose-600">{importError}</p>
              ) : null}

              {isImporting ? (
                <p className="text-xs font-medium text-blue-600">
                  {fillTemplate(t.leadsImport.importingLabel, {
                    done: progress.done,
                    total: progress.total,
                  })}
                </p>
              ) : null}

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                <Button
                  variant="secondary"
                  disabled={isImporting}
                  onClick={() => setStep('mapping')}
                >
                  {t.leadsImport.backButton}
                </Button>
                <Button
                  disabled={isImporting || importableRows.length === 0}
                  onClick={() => void startImport()}
                >
                  {fillTemplate(t.leadsImport.importButton, { count: importableRows.length })}
                </Button>
              </div>
            </div>
          </div>
        )
      ) : null}

      {step === 'done' && summary ? (
        <div className="crm-card animate-card-rise space-y-4 rounded-xl p-6">
          <p className="text-sm font-bold text-slate-900">{t.leadsImport.summaryTitle}</p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
              <p className="text-xs font-medium text-emerald-700">
                {t.leadsImport.summaryImportedLabel}
              </p>
              <p className="text-xl font-bold text-emerald-700">{summary.imported}</p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
              <p className="text-xs font-medium text-amber-700">
                {t.leadsImport.summarySkippedLabel}
              </p>
              <p className="text-xl font-bold text-amber-700">{summary.skippedDuplicates}</p>
            </div>
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-4">
              <p className="text-xs font-medium text-rose-700">
                {t.leadsImport.summaryFailedLabel}
              </p>
              <p className="text-xl font-bold text-rose-700">{summary.failed.length}</p>
            </div>
          </div>

          {summary.warnings.length > 0 ? (
            <div className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50 p-3">
              <p className="text-xs font-semibold text-amber-800">
                {t.leadsImport.summaryWarningsLabel}
              </p>
              {summary.warnings.map((warning) => (
                <p key={warning.lineNumber} className="text-xs text-amber-700">
                  {fillTemplate(t.leadsImport.warningLine, {
                    line: warning.lineNumber,
                    reason: warning.reason,
                  })}
                </p>
              ))}
            </div>
          ) : null}

          {summary.failed.length === 0 ? (
            <p className="text-xs text-slate-500">{t.leadsImport.summaryAllGood}</p>
          ) : (
            <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/60 p-3">
              {summary.failed.map((failure) => (
                <p key={failure.lineNumber} className="text-xs text-slate-600">
                  {fillTemplate(t.leadsImport.failureLine, {
                    line: failure.lineNumber,
                    reason: failure.reason,
                  })}
                </p>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={resetAll}>
              {t.leadsImport.importAnotherButton}
            </Button>
            <Button onClick={() => navigate('/leads')}>{t.leadsImport.backToLeadsButton}</Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
