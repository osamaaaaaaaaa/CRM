import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { fetchProjectReport } from '../../features/reportLinks/links';
import { LoadingState } from '../../components/ui/StateView';

/**
 * The developer's page: one project, one period, no names and no way into the app. The token
 * in the address is the only credential, and the project comes from the link row, never from
 * anything in the URL.
 */
export function ProjectReportPage() {
  const { token } = useParams<{ token: string }>();
  const reportQuery = useQuery({
    queryKey: ['project_report', token ?? ''],
    queryFn: () => fetchProjectReport(token ?? ''),
    enabled: Boolean(token),
  });

  const report = reportQuery.data;

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:py-12" dir="rtl">
      <header className="mb-6 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-blue-700">{ar.app.title}</p>
          <h1 className="mt-0.5 text-xl font-bold text-slate-900">{ar.reportLink.pageTitle}</h1>
          <p className="text-xs text-slate-500">{ar.reportLink.pageSubtitle}</p>
        </div>
      </header>

      {reportQuery.isLoading ? (
        <LoadingState />
      ) : !report ? (
        <div className="crm-card rounded-xl p-8 text-center">
          <p className="text-sm text-slate-600">{ar.reportLink.invalid}</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="crm-card rounded-xl p-5">
            <h2 className="text-lg font-bold text-slate-900">{report.project_name}</h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {ar.reportLink.period}: {formatCairoDate(report.period_start)} -{' '}
              {formatCairoDate(report.period_end)}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="crm-card rounded-xl p-4">
              <p className="text-xs text-slate-500">{ar.reportLink.unitsSold}</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                {report.units_sold}
              </p>
            </div>
            <div className="crm-card rounded-xl p-4">
              <p className="text-xs text-slate-500">{ar.reportLink.totalValue}</p>
              <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                {formatMoneyEGP(report.total_value_minor)}
              </p>
            </div>
            <div className="crm-card rounded-xl p-4">
              <p className="text-xs text-slate-500">{ar.reportLink.commissionDue}</p>
              <p className="mt-1 text-lg font-bold text-emerald-700 tabular-nums">
                {formatMoneyEGP(report.commission_due_minor)}
              </p>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
