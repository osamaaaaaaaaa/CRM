import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { activitiesKeys } from '../activities/queries';
import { dealsKeys } from '../deals/queries';
import { invoicesKeys } from '../invoices/queries';
import { leadsKeys } from '../leads/queries';
import { remindersKeys } from '../reminders/queries';
import { automationKeys } from './queries';
import { runAutomationPass } from './runner';
import type { AutomationPassResult } from './types';

/**
 * Runs one automation pass and refreshes whatever it may have written: the records a rule
 * can change (owner, stage), the reminders it creates and the log itself. The same hook is
 * the catch-up pass on app load and the button on the rules screen.
 */
export function useAutomationRunner() {
  const queryClient = useQueryClient();
  const [isRunning, setIsRunning] = useState(false);

  const run = useCallback(async (): Promise<AutomationPassResult> => {
    setIsRunning(true);
    try {
      const result = await runAutomationPass();
      if (result.fired > 0) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: activitiesKeys.all }),
          queryClient.invalidateQueries({ queryKey: remindersKeys.all }),
          queryClient.invalidateQueries({ queryKey: dealsKeys.all }),
          queryClient.invalidateQueries({ queryKey: leadsKeys.all }),
          queryClient.invalidateQueries({ queryKey: invoicesKeys.all }),
          queryClient.invalidateQueries({ queryKey: automationKeys.runs }),
        ]);
      }
      return result;
    } finally {
      setIsRunning(false);
    }
  }, [queryClient]);

  return { run, isRunning };
}
