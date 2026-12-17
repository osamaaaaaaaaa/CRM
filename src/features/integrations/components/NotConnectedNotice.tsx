import { Button } from '../../../components/ui/Button';
import { arIntegrations } from '../strings';

/** Said once per feature tab, so nobody types a message and wonders why nothing left. */
export function NotConnectedNotice({
  provider,
  onOpenConnections,
}: {
  provider: string;
  onOpenConnections: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
      <p className="text-xs font-medium text-amber-800">
        {arIntegrations.messages.notConnected} — {provider}
      </p>
      <Button variant="secondary" size="sm" onClick={onOpenConnections}>
        {arIntegrations.tabs.connections}
      </Button>
    </div>
  );
}
