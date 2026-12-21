import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { t } from '../../i18n';

/**
 * The join page accepts an invitation exactly once.
 *
 * The guard used to be a piece of state written inside the effect; it is a ref now, because
 * the compiler lint rule forbids the state write there. These tests hold the behaviour the
 * guard exists for: one call to the server, whatever React does with the render.
 */

const acceptInvite = vi.fn(async () => 'member-1');
type Preview = {
  tenant_name: string;
  email_hint: string;
  role: 'sales';
  expired: boolean;
};

const previewInvite = vi.fn(async (): Promise<Preview | null> => ({
  tenant_name: 'شركة اختبار',
  email_hint: 'q***@example.com',
  role: 'sales',
  expired: false,
}));
const assign = vi.fn();

// The signed-in person, switchable per test: the broken case for a token nobody handed out is
// the visitor who has no session yet.
const auth = vi.hoisted(() => ({
  session: { access_token: 't', user: { id: 'u1' } } as unknown,
}));

vi.mock('../../features/team/invites', () => ({
  acceptInvite: () => acceptInvite(),
  previewInvite: () => previewInvite(),
}));

vi.mock('../../features/auth/useAuth', () => ({
  useAuth: () => ({
    session: auth.session,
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
    auth.session = { access_token: 't', user: { id: 'u1' } };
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
    await waitFor(() => expect(screen.getByText(t.join.joining)).toBeTruthy());
    release('member-1');
    // A new member lands on النهاردة, the first screen of every role, not on the dashboard.
    await waitFor(() => expect(assign).toHaveBeenCalledWith('/today'));
  });

  it('explains why an account cannot join a second company', async () => {
    acceptInvite.mockRejectedValueOnce({ code: '42501', message: 'account_in_another_tenant' });
    renderPage();
    await waitFor(() => expect(screen.getByText(t.join.accountInAnotherCompany)).toBeTruthy());
    expect(screen.queryByText('account_in_another_tenant')).toBeNull();
    expect(acceptInvite).toHaveBeenCalledTimes(1);
    expect(assign).not.toHaveBeenCalled();
  });

  it('says what went wrong when the token is refused, and does not retry by itself', async () => {
    acceptInvite.mockImplementationOnce(async () => {
      throw new Error('invite_used');
    });
    renderPage();
    await waitFor(() => expect(screen.getByText(t.join.used)).toBeTruthy());
    expect(acceptInvite).toHaveBeenCalledTimes(1);
  });

  it('settles on an invalid link for a token no invitation carries', async () => {
    auth.session = null;
    previewInvite.mockResolvedValueOnce(null);
    renderPage();

    await waitFor(() => expect(screen.getByText(t.join.notFound)).toBeTruthy());
    expect(screen.queryByText(t.join.loadingInvite)).toBeNull();
    expect(screen.queryByRole('button', { name: t.join.signInButton })).toBeNull();
    expect(screen.queryByRole('button', { name: t.join.signUpButton })).toBeNull();
    expect(acceptInvite).not.toHaveBeenCalled();
  });

  it('settles on an invalid link for a token that is not a token', async () => {
    auth.session = null;
    previewInvite.mockRejectedValueOnce({
      code: '22P02',
      message: 'invalid input syntax for type uuid: "nope"',
    });
    renderPage();

    await waitFor(() => expect(screen.getByText(t.join.notFound)).toBeTruthy());
    expect(screen.queryByText(t.join.loadingInvite)).toBeNull();
    expect(screen.queryByRole('button', { name: t.join.signInButton })).toBeNull();
  });

  it('does not call a good link wrong when the check itself failed', async () => {
    auth.session = null;
    previewInvite.mockRejectedValueOnce({ message: 'Failed to fetch' });
    renderPage();

    await waitFor(() => expect(screen.getByText(t.join.failed)).toBeTruthy());
    expect(screen.queryByText(t.join.notFound)).toBeNull();
    expect(screen.queryByText(t.join.loadingInvite)).toBeNull();
  });

  it('keeps the way in for a live invitation', async () => {
    auth.session = null;
    renderPage();

    await waitFor(() => expect(screen.getByText(/شركة اختبار/)).toBeTruthy());
    // These are links that look like buttons: one control, one tab stop.
    expect(screen.getByRole('link', { name: t.join.signInButton })).toBeTruthy();
    expect(screen.getByRole('link', { name: t.join.signUpButton })).toBeTruthy();
  });
});
