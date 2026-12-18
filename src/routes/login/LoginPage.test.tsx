import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ar } from '../../i18n/ar';

/**
 * The sign-in screen has to tell the truth about what happened.
 *
 * A refused password came back as «حصلت مشكلة في التحميل. جرّب تاني.» because the catch sent every
 * auth failure through the Postgres mapper, which ends on the loading line. The owner read that
 * as the site being down. These tests hold the rejection and the failure apart, in the words the
 * person on the other side reads.
 */

type Submit = (email: string, password: string) => Promise<{ session: null }>;

const signInWithPassword = vi.fn<Submit>(async () => ({ session: null }));
const signUpWithPassword = vi.fn<Submit>(async () => ({ session: null }));

vi.mock('../../features/auth/api', () => ({
  signInWithPassword: (email: string, password: string) => signInWithPassword(email, password),
  signUpWithPassword: (email: string, password: string) => signUpWithPassword(email, password),
}));

const { LoginPage } = await import('./LoginPage');

function renderPage(path = '/login') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <LoginPage />
    </MemoryRouter>
  );
}

async function submit(email: string, password: string, button: string = ar.auth.signInButton) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText(ar.auth.emailLabel), email);
  await user.type(screen.getByLabelText(ar.auth.passwordLabel), password);
  await user.click(screen.getByRole('button', { name: button }));
}

describe('the sign-in screen', () => {
  beforeEach(() => {
    signInWithPassword.mockClear();
    signUpWithPassword.mockClear();
  });

  it('says the email or the password is wrong when the sign-in is refused', async () => {
    signInWithPassword.mockRejectedValueOnce({
      name: 'AuthApiError',
      code: 'invalid_credentials',
      status: 400,
      message: 'Invalid login credentials',
    });
    renderPage();
    await submit('owner@example.test', 'wrong-password');

    await waitFor(() => expect(screen.getByText(ar.auth.errors.wrongCredentials)).toBeTruthy());
    expect(screen.queryByText(ar.errors.genericLoad)).toBeNull();
    expect(screen.queryByText(/invalid_credentials/)).toBeNull();
    expect(screen.queryByText(/Invalid login credentials/)).toBeNull();
  });

  it('says the connection failed when the sign-in never reached the server', async () => {
    signInWithPassword.mockRejectedValueOnce({
      name: 'AuthRetryableFetchError',
      status: 0,
      message: 'Failed to fetch',
    });
    renderPage();
    await submit('owner@example.test', 'wrong-password');

    await waitFor(() => expect(screen.getByText(ar.auth.errors.unreachable)).toBeTruthy());
    expect(screen.queryByText(ar.auth.errors.wrongCredentials)).toBeNull();
    expect(screen.queryByText(ar.errors.genericLoad)).toBeNull();
  });

  it('asks for the address to be confirmed before signing in', async () => {
    signInWithPassword.mockRejectedValueOnce({
      name: 'AuthApiError',
      code: 'email_not_confirmed',
      status: 400,
      message: 'Email not confirmed',
    });
    renderPage();
    await submit('owner@example.test', 'a-real-password');

    await waitFor(() => expect(screen.getByText(ar.auth.errors.emailNotConfirmed)).toBeTruthy());
    expect(screen.queryByText(ar.errors.genericLoad)).toBeNull();
  });

  it('says to sign in instead when the address already has an account', async () => {
    signUpWithPassword.mockRejectedValueOnce({
      name: 'AuthApiError',
      code: 'user_already_exists',
      status: 422,
      message: 'User already registered',
    });
    renderPage('/login?mode=signup');
    await submit('owner@example.test', 'a-real-password', ar.auth.signUpButton);

    await waitFor(() => expect(screen.getByText(ar.auth.errors.emailTaken)).toBeTruthy());
    expect(screen.queryByText(ar.errors.genericLoad)).toBeNull();
  });

  it('keeps a failure nobody named a sentence that fits a failure', async () => {
    signInWithPassword.mockRejectedValueOnce({
      name: 'AuthApiError',
      code: 'unexpected_failure',
      status: 500,
      message: 'boom',
    });
    renderPage();
    await submit('owner@example.test', 'a-real-password');

    await waitFor(() => expect(screen.getByText(ar.auth.errors.generic)).toBeTruthy());
    expect(screen.queryByText(ar.errors.genericLoad)).toBeNull();
    expect(screen.queryByText(ar.auth.errors.wrongCredentials)).toBeNull();
  });

  it('puts no code and no English word in any of its sentences', () => {
    for (const sentence of Object.values(ar.auth.errors)) {
      expect(sentence).not.toMatch(/[A-Za-z]/);
    }
  });
});
