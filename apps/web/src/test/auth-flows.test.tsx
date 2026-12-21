import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { json, mockApi, requestBody, testUser } from './mockApi';
import { renderApp } from './renderApp';

const anonymous = {
  'GET /users/me': () => json(401, { message: 'Unauthorized' }),
  'POST /auth/refresh': () => json(401, { message: 'Session expired' }),
};

describe('routing & session restore', () => {
  it('redirects anonymous visitors from the app to the sign-in page', async () => {
    mockApi(anonymous);
    const { router } = renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/signin');
  });

  it('restores an existing session and shows the welcome page', async () => {
    mockApi({ 'GET /users/me': () => json(200, testUser) });
    renderApp('/');
    expect(
      await screen.findByRole('heading', { name: 'Welcome to the application.' }),
    ).toBeInTheDocument();
    expect(screen.getByText(testUser.email)).toBeInTheDocument();
  });

  it('silently refreshes an expired access token', async () => {
    mockApi({
      'GET /users/me': [() => json(401), () => json(200, testUser)],
      'POST /auth/refresh': () => json(200, testUser),
    });
    renderApp('/');
    expect(
      await screen.findByRole('heading', { name: 'Welcome to the application.' }),
    ).toBeInTheDocument();
  });

  it('sends signed-in users away from the auth pages', async () => {
    mockApi({ 'GET /users/me': () => json(200, testUser) });
    const { router } = renderApp('/signup');
    await screen.findByRole('heading', { name: 'Welcome to the application.' });
    expect(router.state.location.pathname).toBe('/');
  });

  it('redirects unknown routes', async () => {
    mockApi(anonymous);
    const { router } = renderApp('/nope');
    await screen.findByRole('heading', { name: 'Welcome back' });
    expect(router.state.location.pathname).toBe('/signin');
  });
});

describe('sign up', () => {
  it('shows a validation error for each field and does not call the API', async () => {
    const fetchMock = mockApi(anonymous);
    const { user } = renderApp('/signup');
    await user.click(await screen.findByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Name must be at least 3 characters long')).toBeInTheDocument();
    expect(screen.getByText('Password must be at least 8 characters long')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(fetchMock).not.toHaveBeenCalledWith('/api/auth/signup', expect.anything());
  });

  it('validates each field with the required rules', async () => {
    mockApi(anonymous);
    const { user } = renderApp('/signup');
    await user.type(await screen.findByLabelText('Email'), 'not-an-email');
    await user.type(screen.getByLabelText('Name'), 'Jo');
    await user.type(screen.getByLabelText('Password'), 'abcdefgh');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Name must be at least 3 characters long')).toBeInTheDocument();
    expect(screen.getByText('Password must contain at least one number')).toBeInTheDocument();
  });

  it('shows live password requirement feedback', async () => {
    mockApi(anonymous);
    const { user } = renderApp('/signup');
    const checklist = await screen.findByRole('list', { name: 'Password requirements' });
    expect(checklist).toHaveTextContent('At least one number(not met)');

    await user.type(screen.getByLabelText('Password'), 'abc1!');
    expect(checklist).toHaveTextContent('At least one letter(met)');
    expect(checklist).toHaveTextContent('At least one number(met)');
    expect(checklist).toHaveTextContent('At least one special character(met)');
    expect(checklist).toHaveTextContent('At least 8 characters(not met)');
  });

  it('creates the account with normalized values and lands on the app', async () => {
    let body: unknown;
    const fetchMock = mockApi({
      ...anonymous,
      'POST /auth/signup': (init) => {
        body = requestBody(init);
        return json(201, testUser);
      },
    });
    const { user, router } = renderApp('/signup');
    await user.type(await screen.findByLabelText('Email'), '  Jane@Example.com ');
    await user.type(screen.getByLabelText('Name'), ' Jane Doe ');
    await user.type(screen.getByLabelText('Password'), 'S3cure!pass');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(
      await screen.findByRole('heading', { name: 'Welcome to the application.' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    expect(body).toEqual({ email: 'jane@example.com', name: 'Jane Doe', password: 'S3cure!pass' });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/signup',
      expect.objectContaining({ credentials: 'include' }),
    );
  });

  it('shows the API conflict message on the email field', async () => {
    mockApi({
      ...anonymous,
      'POST /auth/signup': () =>
        json(409, { message: 'An account with this email already exists' }),
    });
    const { user } = renderApp('/signup');
    await user.type(await screen.findByLabelText('Email'), 'jane@example.com');
    await user.type(screen.getByLabelText('Name'), 'Jane');
    await user.type(screen.getByLabelText('Password'), 'S3cure!pass');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(
      await screen.findByText('An account with this email already exists'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
  });

  it('disables the submit button while the request is pending', async () => {
    let resolve: (r: Response) => void = () => undefined;
    mockApi({
      ...anonymous,
      'POST /auth/signup': () => new Promise<Response>((r) => (resolve = r)),
    });
    const { user } = renderApp('/signup');
    await user.type(await screen.findByLabelText('Email'), 'jane@example.com');
    await user.type(screen.getByLabelText('Name'), 'Jane');
    await user.type(screen.getByLabelText('Password'), 'S3cure!pass');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('button', { name: /Creating account/ })).toBeDisabled();
    resolve(json(201, testUser));
    await screen.findByRole('heading', { name: 'Welcome to the application.' });
  });

  it('toggles password visibility', async () => {
    mockApi(anonymous);
    const { user } = renderApp('/signup');
    const input = await screen.findByLabelText('Password');
    expect(input).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(input).toHaveAttribute('type', 'text');
  });
});

describe('sign in & log out', () => {
  it('shows the generic error for invalid credentials', async () => {
    mockApi({
      ...anonymous,
      'POST /auth/signin': () => json(401, { message: 'Invalid email or password' }),
    });
    const { user } = renderApp('/signin');
    await user.type(await screen.findByLabelText('Email'), 'jane@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });

  it('explains rate limiting', async () => {
    mockApi({
      ...anonymous,
      'POST /auth/signin': () => json(429, { message: 'ThrottlerException: Too Many Requests' }),
    });
    const { user } = renderApp('/signin');
    await user.type(await screen.findByLabelText('Email'), 'jane@example.com');
    await user.type(screen.getByLabelText('Password'), 'whatever');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Too many attempts/);
  });

  it('signs in, then logs out back to the sign-in page', async () => {
    const fetchMock = mockApi({
      ...anonymous,
      'POST /auth/signin': () => json(200, testUser),
      'POST /auth/logout': () => json(204),
    });
    const { user, router } = renderApp('/signin');
    await user.type(await screen.findByLabelText('Email'), 'jane@example.com');
    await user.type(screen.getByLabelText('Password'), 'S3cure!pass');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await screen.findByRole('heading', { name: 'Welcome to the application.' });
    expect(screen.getByText(/Hi Jane Doe/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Log out' }));
    await screen.findByRole('heading', { name: 'Welcome back' });
    expect(router.state.location.pathname).toBe('/signin');
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/auth/logout',
        expect.objectContaining({ method: 'POST' }),
      ),
    );
  });

  it('logs out locally even if the API is unreachable', async () => {
    mockApi({
      'GET /users/me': () => json(200, testUser),
      'POST /auth/logout': () => Promise.reject(new TypeError('Failed to fetch')),
    });
    const { user } = renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Log out' }));
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });
});
