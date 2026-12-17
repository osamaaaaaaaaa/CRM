import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ar } from '../../i18n/ar';

/**
 * The join page accepts an invitation exactly once.
 *
 * The guard used to be a piece of state written inside the effect; it is a ref now, because
 * the compiler lint rule forbids the state write there. These tests hold the behaviour the
 * guard exists for: one call to the server, whatever React does with the render.
 */

const acceptInvite = vi.fn(async () => 'member-1');
const previewInvite = vi.fn(async () => ({
  tenant_name: 'شركة اختبار',
  email_hint: 'q***@example.com',
  role: 'sales' as const,
  expired: false,
}));
const assign = vi.fn();

vi.mock('../../features/team/invites', () => ({
  acceptInvite: () => acceptInvite(),
  previewInvite: () => previewInvite(),
}));

vi.mock('../../features/auth/useAuth', () => ({
  useAuth: () => ({
    session: { access_token: 't', user: { id: 'u1' } },
    tenantId: null,
    tenantRole: null,
    isLoading: false,
  }),
}));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/join/token-1']}>
      <Routes>
        <Route path="/join/:token" element={<JoinPageUnderTest />} />
      </Routes>
    </MemoryRouter>
  );
}

// Imported after the mocks so the component sees them.
const { JoinPage: JoinPageUnderTest } = await import('./JoinPage');

describe('the join page', () => {
  beforeEach(() => {
    acceptInvite.mockClear();
    previewInvite.mockClear();
    assign.mockClear();
    vi.stubGlobal('location', { ...window.location, assign });
  });

  it('accepts the invitation once and never twice, across re-renders', async () => {
    const view = renderPage();
    await waitFor(() => expect(acceptInvite).toHaveBeenCalledTimes(1));

    view.rerender(
      <MemoryRouter initialEntries={['/join/token-1']}>
        <Routes>
          <Route path="/join/:token" element={<JoinPageUnderTest />} />
        </Routes>
      </MemoryRouter>
    );
    view.rerender(
      <MemoryRouter initialEntries={['/join/token-1']}>
        <Routes>
          <Route path="/join/:token" element={<JoinPageUnderTest />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => expect(previewInvite).toHaveBeenCalled());
    expect(acceptInvite).toHaveBeenCalledTimes(1);
  });

  it('shows the joining line while the accept is in flight', async () => {
    let release: (value: string) => void = () => {};
    acceptInvite.mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          release = resolve;
        })
    );
    renderPage();
    await waitFor(() => expect(screen.getByText(ar.join.joining)).toBeTruthy());
    release('member-1');
    await waitFor(() => expect(assign).toHaveBeenCalledWith('/overview'));
  });

  it('says what went wrong when the token is refused, and does not retry by itself', async () => {
    acceptInvite.mockImplementationOnce(async () => {
      throw new Error('invite_used');
    });
    renderPage();
    await waitFor(() => expect(screen.getByText(ar.join.used)).toBeTruthy());
    expect(acceptInvite).toHaveBeenCalledTimes(1);
  });
});
