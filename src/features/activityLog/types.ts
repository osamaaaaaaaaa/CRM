import type { Database } from '../../types/database';

export type ActivityLogRow = Database['public']['Tables']['activity_log']['Row'];
export type ActivityLogActor =
  Database['public']['Functions']['activity_log_actors']['Returns'][number];

export type ActivityAction = 'insert' | 'update' | 'delete';

export interface ActivityLogFilters {
  /** The member whose writes are shown. Null means the whole team. */
  actorId: string | null;
  /** The audited table. Null means every table. */
  table: string | null;
  /** Cairo calendar day, `YYYY-MM-DD`. Empty means no bound. */
  from: string;
  to: string;
}
