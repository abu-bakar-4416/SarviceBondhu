import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from '../../i18n';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { ALL_NAV_ITEMS, type NavRouteId } from './navigation';

export interface AppShellProps {
  activeRoute: NavRouteId;
  onSelectRoute: (route: NavRouteId) => void;
  onNewJobClick: () => void;
  children: ReactNode;
}

export function AppShell({
  activeRoute,
  onSelectRoute,
  onNewJobClick,
  children,
}: AppShellProps) {
  const { t } = useTranslation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const firstRouteRef = useRef(true);

  const currentNavItem =
    ALL_NAV_ITEMS.find((item) => item.id === activeRoute) ?? ALL_NAV_ITEMS[0];

  useEffect(() => {
    if (firstRouteRef.current) {
      firstRouteRef.current = false;
      return;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
    mainRef.current?.focus({ preventScroll: true });
  }, [activeRoute]);

  return (
    <div className="flex min-h-dvh bg-transparent text-text-primary">
      <a
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          mainRef.current?.focus();
          mainRef.current?.scrollIntoView({ block: 'start' });
        }}
        className="sr-only z-[60] rounded-xl bg-primary-700 px-4 py-3 text-sm font-semibold text-white shadow-modal focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        {t('common.skipToContent')}
      </a>

      <Sidebar
        activeRoute={activeRoute}
        onSelectRoute={onSelectRoute}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          pageTitle={t(currentNavItem.labelKey)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNewJobClick={onNewJobClick}
        />

        <main
          id="main-content"
          ref={mainRef}
          tabIndex={-1}
          className="flex-1 px-4 py-5 outline-none sm:px-6 sm:py-7 lg:px-8"
        >
          <div className="mx-auto w-full max-w-[1440px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
