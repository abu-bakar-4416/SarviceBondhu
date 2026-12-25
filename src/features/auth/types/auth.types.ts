export type AuthScreenRoute =
  | 'login'
  | 'register'
  | 'forgot-password'
  | 'accept-invite';

export type WorkspaceMode = 'demo' | 'auth' | 'shop-select' | 'live';

const AUTH_ROUTE_PATHS: Record<AuthScreenRoute, string> = {
  login: '/login',
  register: '/register',
  'forgot-password': '/forgot-password',
  'accept-invite': '/accept-invite',
};

export function getAuthRouteFromPathname(pathname: string): AuthScreenRoute | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/login') return 'login';
  if (clean === '/register') return 'register';
  if (clean === '/forgot-password') return 'forgot-password';
  if (clean === '/accept-invite') return 'accept-invite';
  return null;
}

export function getInviteQueryPrefill(search: string): {
  invitationId: string;
  mobileNumber: string;
  isInitialSetup: boolean;
} {
  try {
    const params = new URLSearchParams(search);
    return {
      invitationId:
        params.get('invitationId')?.trim() || params.get('invite')?.trim() || '',
      mobileNumber: params.get('mobile')?.trim() || '',
      isInitialSetup: params.get('setup') === 'initial',
    };
  } catch {
    return { invitationId: '', mobileNumber: '', isInitialSetup: false };
  }
}

export function pushAuthRoutePath(route: AuthScreenRoute): void {
  try {
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      const targetPath = AUTH_ROUTE_PATHS[route];
      if (window.location.pathname !== targetPath) {
        window.history.replaceState(null, '', targetPath + window.location.search);
      }
    }
  } catch {
    // Ignore history API restrictions
  }
}

export function resetUrlToWorkspaceRoot(): void {
  try {
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      if (
        getAuthRouteFromPathname(window.location.pathname) !== null ||
        window.location.search
      ) {
        window.history.replaceState(null, '', '/');
      }
    }
  } catch {
    // Ignore history API restrictions
  }
}
