import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  fetchAuthenticatedUserAndShops,
  isSupabaseConfigured,
  isProductionConfigMissing,
  resolveAuthErrorMessage,
  signOutCurrentUser,
  supabase,
  type ShopMembershipSummary,
  type UserProfileSummary,
} from '../../../services';
import { useTranslation } from '../../../i18n';
import {
  getAuthRouteFromPathname,
  pushAuthRoutePath,
  resetUrlToWorkspaceRoot,
  type AuthScreenRoute,
  type WorkspaceMode,
} from '../types/auth.types';

export interface AuthContextValue {
  isLiveBackendAvailable: boolean;
  authLoading: boolean;
  session: Session | null;
  userProfile: UserProfileSummary | null;
  shops: ShopMembershipSummary[];
  activeShop: ShopMembershipSummary | null;
  shopsError: string | null;
  workspaceMode: WorkspaceMode;
  authScreen: AuthScreenRoute;
  setAuthScreen: (screen: AuthScreenRoute) => void;
  openAuthScreen: (screen?: AuthScreenRoute) => void;
  enterDemoWorkspace: () => void;
  selectShop: (organizationId: string) => void;
  openShopSwitcher: () => void;
  refreshSessionAndShops: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();

  const initialUrlScreen =
    typeof window !== 'undefined'
      ? getAuthRouteFromPathname(window.location.pathname)
      : null;

  const [authScreen, setAuthScreenState] = useState<AuthScreenRoute>(
    initialUrlScreen ?? 'login'
  );

  // Safe transition: mock-data preview stays accessible when Supabase isn't configured,
  // unless an explicit auth deep link (/login, /register, /forgot-password, /accept-invite) is opened.
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>(() => {
    if (isSupabaseConfigured) {
      return 'auth';
    }
    return initialUrlScreen || isProductionConfigMissing ? 'auth' : 'demo';
  });

  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileSummary | null>(null);
  const [shops, setShops] = useState<ShopMembershipSummary[]>([]);
  const [activeShop, setActiveShop] = useState<ShopMembershipSummary | null>(null);
  const [shopsError, setShopsError] = useState<string | null>(null);
  const tRef = useRef(t);
  tRef.current = t;
  const activeShopRef = useRef<ShopMembershipSummary | null>(null);
  activeShopRef.current = activeShop;
  const sessionLoadSeqRef = useRef(0);

  const setAuthScreen = useCallback((screen: AuthScreenRoute) => {
    setAuthScreenState(screen);
    pushAuthRoutePath(screen);
  }, []);

  const loadShopsForSession = useCallback(
    async (nextSession: Session | null, keepSelectorIfMulti = false) => {
      const seq = ++sessionLoadSeqRef.current;

      if (!nextSession) {
        setSession(null);
        setUserProfile(null);
        setShops([]);
        setActiveShop(null);
        setShopsError(null);
        setWorkspaceMode((prev) => (prev === 'demo' && !isSupabaseConfigured && !isProductionConfigMissing ? 'demo' : 'auth'));
        setAuthLoading(false);
        return;
      }

      setSession(nextSession);
      setAuthLoading(true);
      setShopsError(null);

      try {
        const { profile, shops: loadedShops } = await fetchAuthenticatedUserAndShops(
          nextSession.user.id
        );
        if (seq !== sessionLoadSeqRef.current) return;

        setUserProfile(profile);
        setShops(loadedShops);

        const accessibleShops = loadedShops.filter((s) => s.is_accessible);
        const prevActive = activeShopRef.current;
        const resolvedActive =
          prevActive &&
          accessibleShops.some((s) => s.organization_id === prevActive.organization_id)
            ? (accessibleShops.find(
                (s) => s.organization_id === prevActive.organization_id
              ) ?? null)
            : !keepSelectorIfMulti && accessibleShops.length === 1
              ? accessibleShops[0]
              : null;

        setActiveShop(resolvedActive);

        if (resolvedActive && !keepSelectorIfMulti) {
          setWorkspaceMode('live');
          resetUrlToWorkspaceRoot();
        } else {
          setWorkspaceMode('shop-select');
        }
      } catch (err) {
        if (seq !== sessionLoadSeqRef.current) return;
        setShopsError(resolveAuthErrorMessage(err, tRef.current));
        setWorkspaceMode('shop-select');
      } finally {
        if (seq === sessionLoadSeqRef.current) {
          setAuthLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        return loadShopsForSession(data.session ?? null);
      })
      .catch(() => {
        if (!mounted) return;
        setAuthLoading(false);
        setWorkspaceMode('auth');
      });

    const { data: authListener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      if (event === 'TOKEN_REFRESHED') {
        setSession(nextSession);
        return;
      }
      void loadShopsForSession(nextSession);
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [loadShopsForSession]);

  const openAuthScreen = useCallback(
    (screen: AuthScreenRoute = 'login') => {
      setAuthScreenState(screen);
      setWorkspaceMode('auth');
      pushAuthRoutePath(screen);
    },
    []
  );

  const enterDemoWorkspace = useCallback(() => {
    if (isProductionConfigMissing) return;
    setWorkspaceMode('demo');
    resetUrlToWorkspaceRoot();
  }, []);

  const selectShop = useCallback((organizationId: string) => {
    setShops((currentShops) => {
      const target = currentShops.find(
        (s) => s.organization_id === organizationId && s.is_accessible
      );
      if (target) {
        setActiveShop(target);
        setWorkspaceMode('live');
        resetUrlToWorkspaceRoot();
      }
      return currentShops;
    });
  }, []);

  const openShopSwitcher = useCallback(() => {
    setWorkspaceMode('shop-select');
  }, []);

  const refreshSessionAndShops = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return;
    const { data } = await supabase.auth.getSession();
    await loadShopsForSession(data.session ?? null, false);
  }, [loadShopsForSession]);

  const signOut = useCallback(async () => {
    setAuthLoading(true);
    try {
      await signOutCurrentUser();
    } finally {
      setSession(null);
      setUserProfile(null);
      setShops([]);
      setActiveShop(null);
      setShopsError(null);
      setAuthScreenState('login');
      setWorkspaceMode('auth');
      pushAuthRoutePath('login');
      setAuthLoading(false);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      isLiveBackendAvailable: isSupabaseConfigured,
      authLoading,
      session,
      userProfile,
      shops,
      activeShop,
      shopsError,
      workspaceMode,
      authScreen,
      setAuthScreen,
      openAuthScreen,
      enterDemoWorkspace,
      selectShop,
      openShopSwitcher,
      refreshSessionAndShops,
      signOut,
    }),
    [
      authLoading,
      session,
      userProfile,
      shops,
      activeShop,
      shopsError,
      workspaceMode,
      authScreen,
      setAuthScreen,
      openAuthScreen,
      enterDemoWorkspace,
      selectShop,
      openShopSwitcher,
      refreshSessionAndShops,
      signOut,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return ctx;
}
