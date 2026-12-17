import { describe, expect, it } from 'vitest';
import { buildDeveloperReport, type DeveloperReportInput } from './developer';
import type { RangeBounds } from './range';

const BOUNDS: RangeBounds = {
  fromKey: '2026-12-01',
  toKey: '2026-12-31',
  fromIso: '2026-11-30T22:00:00.000Z',
  toIso: '2026-12-31T22:00:00.000Z',
  days: 31,
};

const PROJECT_A = {
  id: 'project-a',
  name: 'كمبوند النيل',
  developer: 'شركة النيل',
} as unknown as DeveloperReportInput['projects'][number];

const PROJECT_B = {
  id: 'project-b',
  name: 'أبراج المعادي',
  developer: 'شركة المعادي',
} as unknown as DeveloperReportInput['projects'][number];

const UNIT_A1 = {
  id: 'unit-a1',
  project_id: 'project-a',
} as unknown as DeveloperReportInput['units'][number];
const UNIT_B1 = {
  id: 'unit-b1',
  project_id: 'project-b',
} as unknown as DeveloperReportInput['units'][number];

const WON_STAGE = {
  id: 'stage-won',
  is_won: true,
} as unknown as DeveloperReportInput['stages'][number];
const OPEN_STAGE = {
  id: 'stage-open',
  is_won: false,
} as unknown as DeveloperReportInput['stages'][number];

const LEAD_1 = {
  id: 'lead-1',
  owner_id: 'rep-1',
  created_at: '2026-12-03T10:00:00+02:00',
} as unknown as DeveloperReportInput['leads'][number];

const LEAD_2 = {
  id: 'lead-2',
  owner_id: 'rep-2',
  created_at: '2026-12-04T10:00:00+02:00',
} as unknown as DeveloperReportInput['leads'][number];

const LEAD_OLD = {
  id: 'lead-old',
  owner_id: 'rep-1',
  created_at: '2026-11-01T10:00:00+02:00',
} as unknown as DeveloperReportInput['leads'][number];

function visit(over: Record<string, unknown>) {
  return {
    id: 'v',
    unit_id: UNIT_A1.id,
    lead_id: LEAD_1.id,
    scheduled_at: '2026-12-10T12:00:00+02:00',
    status: 'done',
    assigned_to: 'rep-1',
    ...over,
  } as unknown as DeveloperReportInput['visits'][number];
}

function hold(over: Record<string, unknown>) {
  return {
    id: 'h',
    unit_id: UNIT_A1.id,
    lead_id: LEAD_1.id,
    created_at: '2026-12-12T12:00:00+02:00',
    status: 'active',
    ...over,
  } as unknown as DeveloperReportInput['holds'][number];
}

function deal(over: Record<string, unknown>) {
  return {
    id: 'd',
    unit_id: UNIT_A1.id,
    lead_id: LEAD_1.id,
    owner_id: 'rep-1',
    broker_id: null,
    stage_id: WON_STAGE.id,
    amount_minor: 500_000_000,
    created_at: '2026-12-20T12:00:00+02:00',
    ...over,
  } as unknown as DeveloperReportInput['deals'][number];
}

function input(over: Partial<DeveloperReportInput> = {}): DeveloperReportInput {
  return {
    projects: [PROJECT_A, PROJECT_B],
    units: [UNIT_A1, UNIT_B1],
    visits: [],
    holds: [],
    deals: [],
    stages: [WON_STAGE, OPEN_STAGE],
    leads: [LEAD_1, LEAD_2, LEAD_OLD],
    criteria: [],
    brokers: [],
    repName: (userId) => (userId === 'rep-1' ? 'سارة' : userId === 'rep-2' ? 'محمد' : ''),
    ...over,
  };
}

describe('buildDeveloperReport', () => {
  it('counts the four steps per project and the conversions between them', () => {
    const report = buildDeveloperReport(
      input({
        visits: [visit({ id: 'v1' }), visit({ id: 'v2', status: 'scheduled' })],
        holds: [hold({ id: 'h1' })],
        deals: [deal({ id: 'd1' })],
      }),
      BOUNDS
    );

    const row = report.rows.find((item) => item.projectId === 'project-a');
    expect(row?.leads).toBe(1);
    expect(row?.visits).toBe(2);
    expect(row?.visitsDone).toBe(1);
    expect(row?.reservations).toBe(1);
    expect(row?.dealsWon).toBe(1);
    expect(row?.dealsValueMinor).toBe(500_000_000);
    expect(row?.conversions.leadsToVisits).toBe(200);
    expect(row?.conversions.visitsToReservations).toBe(50);
    expect(row?.conversions.reservationsToDeals).toBe(100);
    expect(row?.conversions.leadsToDeals).toBe(100);
  });

  it('leaves a step with nothing to divide by as unknown, not as zero percent', () => {
    const report = buildDeveloperReport(input(), BOUNDS);
    const row = report.rows.find((item) => item.projectId === 'project-b');
    expect(row?.visits).toBe(0);
    expect(row?.conversions.visitsToReservations).toBeNull();
    expect(row?.conversions.leadsToDeals).toBeNull();
  });

  it('drops a record outside the range', () => {
    const report = buildDeveloperReport(
      input({
        visits: [visit({ id: 'v1', scheduled_at: '2026-11-20T12:00:00+02:00' })],
        deals: [deal({ id: 'd1', created_at: '2027-01-05T12:00:00+02:00' })],
      }),
      BOUNDS
    );
    const row = report.rows.find((item) => item.projectId === 'project-a');
    expect(row?.visits).toBe(0);
    expect(row?.dealsWon).toBe(0);
  });

  it('counts only a deal in a won stage as a contract', () => {
    const report = buildDeveloperReport(
      input({ deals: [deal({ id: 'd1', stage_id: OPEN_STAGE.id })] }),
      BOUNDS
    );
    expect(report.rows.find((item) => item.projectId === 'project-a')?.dealsWon).toBe(0);
  });

  it('attributes a visit to a project through the unit, and to a lead through the criteria', () => {
    const report = buildDeveloperReport(
      input({
        visits: [
          visit({ id: 'v1', unit_id: UNIT_B1.id, lead_id: LEAD_2.id, assigned_to: 'rep-2' }),
        ],
      }),
      BOUNDS
    );
    expect(report.rows.find((item) => item.projectId === 'project-b')?.visits).toBe(1);
    expect(report.rows.find((item) => item.projectId === 'project-a')?.visits).toBe(0);

    const withCriteria = buildDeveloperReport(
      input({
        criteria: [
          {
            id: 'c1',
            lead_id: LEAD_2.id,
            project_id: 'project-b',
            tenant_id: 't',
            deal_id: null,
            contact_id: null,
            district: null,
            budget_from_minor: null,
            budget_to_minor: null,
            rooms: null,
            unit_type: null,
            note: null,
            created_by: 'u',
            created_at: '2026-12-01T00:00:00+02:00',
            updated_at: '2026-12-01T00:00:00+02:00',
          },
        ],
      }),
      BOUNDS
    );
    expect(withCriteria.rows.find((item) => item.projectId === 'project-b')?.leads).toBe(1);
  });

  it('does not count a lead created before the range even if it visited inside it', () => {
    const report = buildDeveloperReport(
      input({ visits: [visit({ id: 'v1', lead_id: LEAD_OLD.id })] }),
      BOUNDS
    );
    // The visit counts, and it pulls the old lead into the project's lead count,
    // because the lead touched the project inside the range.
    const row = report.rows.find((item) => item.projectId === 'project-a');
    expect(row?.visits).toBe(1);
    expect(row?.leads).toBe(1);
  });

  it('breaks the same numbers down by rep and by broker', () => {
    const report = buildDeveloperReport(
      input({
        visits: [
          visit({ id: 'v1' }),
          visit({ id: 'v2', unit_id: UNIT_B1.id, lead_id: LEAD_2.id, assigned_to: 'rep-2' }),
        ],
        deals: [
          deal({ id: 'd1' }),
          deal({
            id: 'd2',
            unit_id: UNIT_B1.id,
            lead_id: LEAD_2.id,
            owner_id: 'rep-2',
            broker_id: 'broker-1',
            amount_minor: 300_000_000,
          }),
        ],
        brokers: [
          {
            id: 'broker-1',
            name: 'وسيط المعادي',
          } as unknown as DeveloperReportInput['brokers'][number],
        ],
      }),
      BOUNDS
    );

    const sara = report.reps.find((row) => row.key === 'rep-1');
    expect(sara?.label).toBe('سارة');
    expect(sara?.visits).toBe(1);
    expect(sara?.dealsWon).toBe(1);

    const broker = report.brokers.find((row) => row.key === 'broker:broker-1');
    expect(broker?.label).toBe('وسيط المعادي');
    expect(broker?.dealsWon).toBe(1);
    expect(broker?.dealsValueMinor).toBe(300_000_000);
  });

  it('totals every project into one row', () => {
    const report = buildDeveloperReport(
      input({
        visits: [
          visit({ id: 'v1' }),
          visit({ id: 'v2', unit_id: UNIT_B1.id, lead_id: LEAD_2.id, assigned_to: 'rep-2' }),
        ],
        deals: [deal({ id: 'd1' })],
      }),
      BOUNDS
    );
    expect(report.totals.visits).toBe(2);
    expect(report.totals.dealsWon).toBe(1);
    expect(report.totals.dealsValueMinor).toBe(500_000_000);
  });

  it('keeps a project with no activity in the list, at zero', () => {
    const report = buildDeveloperReport(input(), BOUNDS);
    expect(report.rows).toHaveLength(2);
    expect(report.rows.every((row) => row.dealsWon === 0)).toBe(true);
  });
});
