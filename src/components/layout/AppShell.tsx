import { useState, type ReactNode } from 'react';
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

  const currentNavItem =
    ALL_NAV_ITEMS.find((item) => item.id === activeRoute) ?? ALL_NAV_ITEMS[0];

  return (
    <div className="flex min-h-screen bg-canvas text-text-primary">
      <Sidebar
        activeRoute={activeRoute}
        onSelectRoute={onSelectRoute}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          pageTitle={t(currentNavItem.labelKey)}
          pagePath={currentNavItem.path}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNewJobClick={onNewJobClick}
        />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-[1400px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
