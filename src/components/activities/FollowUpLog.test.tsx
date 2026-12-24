import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { t } from '../../i18n';
import type { Activity } from '../../features/activities/types';
import type { TeamMember } from '../../features/team/types';

const addNote = vi.fn();

const activities: Activity[] = [
  {
    id: 'n1',
    tenant_id: 't1',
    kind: 'note',
    subject: 'العميل لم يرد',
    description: 'العميل لم يرد',
    due_at: null,
    completed_at: null,
    outcome: null,
    priority: 'medium',
    lead_id: 'lead-1',
    deal_id: null,
    contact_id: null,
    company_id: null,
    assigned_to: null,
    created_by: 'u1',
    created_at: '2026-12-17T08:00:00+00:00',
    updated_at: '2026-12-17T08:00:00+00:00',
  },
  {
    id: 'n2',
    tenant_id: 't1',
    kind: 'note',
    subject: 'اتواصلت معاه',
    description: 'اتواصلت معاه وحجز معاينة',
    due_at: null,
    completed_at: null,
    outcome: null,
    priority: 'medium',
    lead_id: 'lead-1',
    deal_id: null,
    contact_id: null,
    company_id: null,
    assigned_to: null,
    created_by: 'u2',
    created_at: '2026-12-17T09:00:00+00:00',
    updated_at: '2026-12-17T09:00:00+00:00',
  },
];

const members: TeamMember[] = [
  {
    id: 'm1',
    tenant_id: 't1',
    user_id: 'u1',
    email: 'osama@example.com',
    display_name: 'أسامة',
    role: 'owner',
    status: 'active',
    created_at: '2026-12-15T10:00:00+00:00',
  },
  {
    id: 'm2',
    tenant_id: 't1',
    user_id: 'u2',
    email: 'ahmed@example.com',
    display_name: null,
    role: 'sales',
    status: 'active',
    created_at: '2026-12-15T10:00:00+00:00',
  },
];

vi.mock('../../features/activities/queries', () => ({
  useActivitiesQuery: () => ({
    data: activities,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

// The composer's voice path reaches the Supabase client through three modules; one stub
// for the client keeps the log's own behaviour under test without a network or an env file.
vi.mock('../../lib/supabase', () => ({
  supabase: {},
  supabaseUrl: 'https://test.supabase.co',
  supabasePublishableKey: 'test-publishable-key',
}));

vi.mock('../../features/activities/voiceApi', () => ({
  useVoiceNotesQuery: () => ({ data: {}, refetch: vi.fn() }),
  uploadVoiceNote: vi.fn(),
  removeVoiceNote: vi.fn(),
}));

vi.mock('../../features/activities/mutations', () => ({
  useAddNoteMutation: () => ({ mutateAsync: addNote, isPending: false }),
}));

vi.mock('../../features/team/queries', () => ({
  useTeamQuery: () => ({ data: members, isLoading: false, isError: false }),
}));

vi.mock('../../features/reminders/useNow', () => ({
  useNow: () => new Date('2026-12-17T11:00:00+02:00'),
}));

import { FollowUpLog } from './FollowUpLog';

function renderLog(canWrite: boolean, fullLogHref?: string) {
  return render(
    <MemoryRouter>
      <FollowUpLog
        kind="lead"
        recordId="lead-1"
        title={t.leads.timelineTitle}
        fullLogHref={fullLogHref}
        canWrite={canWrite}
        currentUserId="u1"
      />
    </MemoryRouter>
  );
}

describe('FollowUpLog', () => {
  beforeEach(() => {
    addNote.mockReset();
    addNote.mockResolvedValue({ ...activities[0], id: 'n3', created_by: 'u1' });
  });

  // Changed on purpose: a person is never printed by their address, so a member with no
  // name yet reads as the handle in front of the `@`.
  it('signs every entry with the name of its author and never with an address', () => {
    renderLog(false);
    expect(screen.getByText('أسامة')).toBeDefined();
    expect(screen.getByText('ahmed')).toBeDefined();
    expect(screen.queryByText(/@/)).toBeNull();
  });

  it('leaves out the full-log link when the record adds everything inline', () => {
    renderLog(true);
    expect(screen.queryByRole('link', { name: t.followUp.fullLog })).toBeNull();
    expect(document.querySelector('a[href^="/activities/new"]')).toBeNull();
  });

  it('shows the newest note first', () => {
    renderLog(false);
    const entries = screen.getAllByRole('listitem');
    expect(entries[0]?.textContent).toContain('اتواصلت معاه وحجز معاينة');
    expect(entries[1]?.textContent).toContain('العميل لم يرد');
  });

  // Changed on purpose: entries now sit under a day heading, so each one shows the time
  // of day and keeps the full date and the relative age on hover.
  it('shows the time of day and keeps the exact date on hover', () => {
    renderLog(false);
    const times = document.querySelectorAll('time');
    expect(times.length).toBeGreaterThan(0);
    expect(times[0]?.getAttribute('title')).toContain('٢٠٢٦');
  });

  it('shows how many entries the log holds', () => {
    renderLog(false);
    expect(screen.getByText(t.followUp.entryCount.replace('{count}', '2'))).toBeDefined();
  });

  it('gives a viewer the log and no composer', () => {
    renderLog(false);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: t.followUp.composerSend })).toBeNull();
  });

  it('sends a note on Enter, on the lead, as the signed-in user', async () => {
    const user = userEvent.setup();
    renderLog(true);

    const box = screen.getByRole('textbox');
    await user.type(box, 'العميل لم يرد');
    await user.keyboard('{Enter}');

    await waitFor(() => expect(addNote).toHaveBeenCalledTimes(1));
    expect(addNote.mock.calls[0]?.[0]).toMatchObject({
      kind: 'note',
      subject: 'العميل لم يرد',
      description: 'العميل لم يرد',
      lead_id: 'lead-1',
      created_by: 'u1',
    });
    expect((box as HTMLTextAreaElement).value).toBe('');
  });

  it('makes a new line on Shift+Enter instead of sending', async () => {
    const user = userEvent.setup();
    renderLog(true);

    const box = screen.getByRole('textbox');
    await user.type(box, 'سطر أول');
    await user.keyboard('{Shift>}{Enter}{/Shift}');
    await user.type(box, 'سطر تاني');

    expect(addNote).not.toHaveBeenCalled();
    expect((box as HTMLTextAreaElement).value).toBe('سطر أول\nسطر تاني');
  });

  it('does not send an empty box', async () => {
    const user = userEvent.setup();
    renderLog(true);

    await user.type(screen.getByRole('textbox'), '   ');
    await user.keyboard('{Enter}');
    expect(addNote).not.toHaveBeenCalled();
  });
});
