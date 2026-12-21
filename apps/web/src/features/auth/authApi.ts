import { apiRequest } from '../../lib/api';
import type { SignInValues, SignUpValues } from './schemas';
import type { User } from './types';

export const authApi = {
  signUp: (values: SignUpValues) =>
    apiRequest<User>('/auth/signup', { method: 'POST', body: values, retryOnUnauthorized: false }),
  signIn: (values: SignInValues) =>
    apiRequest<User>('/auth/signin', { method: 'POST', body: values, retryOnUnauthorized: false }),
  signOut: () => apiRequest<void>('/auth/logout', { method: 'POST', retryOnUnauthorized: false }),
  /** Protected endpoint; also used to restore the session on page load. */
  me: () => apiRequest<User>('/users/me'),
};
