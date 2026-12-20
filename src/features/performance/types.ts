/**
 * What «أداء الفريق» counts, and what it ranks by.
 *
 * The numbers come from `team_performance` in one call; the ranking is decided here so the
 * screen, the member page and the report all order the team the same way.
 */

export type RankingMetric = 'target_share' | 'deals_won';

/**
 * The one switch the ranking reads.
 *
 * `target_share` ranks by the share of the month's target a member reached; `deals_won` ranks
 * by how many deals they closed. Both are implemented, the screen prints the other number
 * beside the chosen one, and changing this constant is the whole change.
 */
export const RANKING_METRIC: RankingMetric = 'target_share';

/** A member with nothing recorded for this many days reads as idle, visibly. */
export const IDLE_AFTER_DAYS = 7;

/** An open deal with no movement for this long is reported as stalled, with its age. */
export const STALL_AFTER_DAYS = 14;

/** One open deal that has not moved. Deal-level, so it only exists on the fallback path. */
export interface StalledDeal {
  dealId: string;
  title: string;
  ownerId: string;
  amountMinor: number;
  /** Whole days since the deal last moved. */
  daysStalled: number;
}

export interface MemberMetrics {
  userId: string;
  leadsOwned: number;
  leadsTouched: number;
  followupsDue: number;
  followupsOverdue: number;
  dealsOpen: number;
  dealsWon: number;
  dealsLost: number;
  wonMinor: number;
  targetMinor: number;
  /** The latest task, lead or deal timestamp; null when the member never did anything. */
  lastActivityAt: string | null;
  /**
   * The four figures the score needs beyond the counts above. The database function does not
   * return them yet, so they are optional: a screen that does not have them shows the metric
   * as unavailable instead of scoring everyone zero on it.
   */
  /** Leads created inside the window and owned by the member. */
  leadsCreated?: number;
  /** Of those leads, the ones a deal was opened from. */
  leadsConverted?: number;
  /** Leads on the member's name whose last movement is before the window. */
  leadsStale?: number;
  /** Median minutes from a new lead to its first logged contact; null when none was logged. */
  firstResponseMinutes?: number | null;
  /** Follow-ups due in the window that were closed by their due date. */
  followupsOnTime?: number;
  /** Every follow-up due in the window, closed or still open. */
  followupsSettled?: number;
}

export interface HistoryPoint {
  userId: string;
  /** `yyyy-mm`, the Cairo month. */
  month: string;
  leadsTouched: number;
  dealsWon: number;
  wonMinor: number;
  targetMinor: number;
}

export interface TeamPerformancePayload {
  from: string;
  to: string;
  members: MemberMetrics[];
  history: HistoryPoint[];
  /**
   * The open deals that have not moved for `STALL_AFTER_DAYS`. The database function does not
   * return them, so this is absent on the function path and the weekly report says so instead
   * of printing an empty list as if nothing were stalled.
   */
  stalled?: StalledDeal[];
}

/** One member with a name and the figures the screen derives from the raw counts. */
export interface TeamMemberPerformance extends MemberMetrics {
  name: string;
  role: string;
  /** Share of the target reached, `null` when no target is set. */
  achievedPct: number | null;
  /** Won out of the deals that closed, `null` when none closed. */
  winRatePct: number | null;
  /** Whole days since their last recorded movement; `null` when there is none. */
  idleDays: number | null;
  isIdle: boolean;
}

export interface RankedMember extends TeamMemberPerformance {
  /** 1 is the best. */
  rank: number;
}
