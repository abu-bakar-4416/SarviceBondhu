import { useEffect } from 'react';
import { LogIn, LogOut, Wrench, X } from 'lucide-react';
import { useAuth } from '../../features/auth/context/AuthContext';
import { useTranslation } from '../../i18n';
import { cn } from '../../utils/cn';
import {
  PRIMARY_NAV_ITEMS,
  SECONDARY_NAV_ITEMS,
  type NavItem,
  type NavRouteId,
} from './navigation';

export interface SidebarProps {
  activeRoute: NavRouteId;
  onSelectRoute: (route: NavRouteId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function BrandMark({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();

  return (
    <div
      className={cn(
        'flex h-16 shrink-0 items-center border-b border-border-default',
        compact ? 'justify-center px-2 lg:justify-start lg:px-5' : 'px-5'
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-800 text-white shadow-xs"
          aria-hidden="true"
        >
          <Wrench className="h-4.5 w-4.5 stroke-[1.75]" />
        </div>
        <div className={cn('min-w-0', compact && 'hidden lg:block')}>
          <span className="block truncate text-[15px] font-semibold tracking-tight text-primary-950">
            {t('app.name')}
          </span>
          <span className="block truncate text-[11px] font-medium text-text-muted">
            {t('app.tagline')}
          </span>
        </div>
      </div>
    </div>
  );
}

function NavButton({
  item,
  isActive,
  compact,
  onClick,
}: {
  item: NavItem;
  isActive: boolean;
  compact?: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  const Icon = item.icon;
  const label = t(item.labelKey);

  return (
    <button
      type="button"
      onClick={onClick}
      title={compact ? label : undefined}
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        'group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-150',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600',
        compact && 'justify-center px-0 lg:justify-start lg:px-3',
        isActive
          ? 'bg-primary-50 text-primary-800'
          : 'text-text-secondary hover:bg-canvas hover:text-text-primary'
      )}
    >
      <Icon
        className={cn(
          'h-[18px] w-[18px] shrink-0 stroke-[1.75] transition-colors duration-150',
          isActive
            ? 'text-primary-600'
            : 'text-text-muted group-hover:text-text-primary'
        )}
        aria-hidden="true"
      />
      <span className={cn('truncate', compact && 'hidden lg:inline')}>
        {label}
      </span>
    </button>
  );
}

function SidebarNavContent({
  activeRoute,
  onSelectRoute,
  compact = false,
}: {
  activeRoute: NavRouteId;
  onSelectRoute: (route: NavRouteId) => void;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const { workspaceMode, activeShop, openAuthScreen, signOut } = useAuth();
  const isLive = workspaceMode === 'live' && Boolean(activeShop);

  const liveRoleLabel = isLive && activeShop
    ? activeShop.member_role === 'owner'
      ? t('roles.owner')
      : activeShop.member_role === 'manager'
        ? t('roles.manager')
        : t('roles.technician')
    : '';

  return (
    <div className="flex flex-1 flex-col justify-between overflow-y-auto px-3 py-4">
      <nav aria-label={t('nav.primaryAriaLabel')} className="space-y-1">
        {PRIMARY_NAV_ITEMS.map((item) => (
          <NavButton
            key={item.id}
            item={item}
            isActive={activeRoute === item.id}
            compact={compact}
            onClick={() => onSelectRoute(item.id)}
          />
        ))}
      </nav>

      <div className="mt-6 border-t border-border-default pt-4">
        <nav aria-label={t('nav.secondaryAriaLabel')} className="space-y-1">
          {SECONDARY_NAV_ITEMS.map((item) => (
            <NavButton
              key={item.id}
              item={item}
              isActive={activeRoute === item.id}
              compact={compact}
              onClick={() => onSelectRoute(item.id)}
            />
          ))}
        </nav>

        <div
          className={cn(
            'mt-4 rounded-lg border border-border-default bg-canvas px-3 py-2.5 space-y-2',
            compact && 'hidden lg:block'
          )}
        >
          <div>
            <p className="truncate text-xs font-semibold text-text-primary">
              {isLive ? activeShop?.shop_name : t('app.demoCenterName')}
            </p>
            <p className="truncate text-[11px] text-text-muted">
              {isLive ? liveRoleLabel : t('app.demoCenterSubtitle')}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (isLive) {
                void signOut();
              } else {
                openAuthScreen('login');
              }
            }}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-border-default bg-surface px-2.5 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-subtle hover:text-text-primary focus-visible:outline-2 focus-visible:outline-primary-600"
          >
            {isLive ? (
              <>
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                {t('auth.signOut')}
              </>
            ) : (
              <>
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                {t('auth.openAuthPreview')}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Sidebar({
  activeRoute,
  onSelectRoute,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  useEffect(() => {
    if (!mobileOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseMobile();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileOpen, onCloseMobile]);

  const handleSelect = (route: NavRouteId) => {
    onSelectRoute(route);
    onCloseMobile();
  };

  return (
    <>
      {/* Tablet (72px icon rail) & Desktop (240px full sidebar) */}
      <aside
        aria-label="Sidebar"
        className="hidden md:flex md:w-[72px] lg:w-[240px] shrink-0 flex-col border-r border-border-default bg-surface"
      >
        <BrandMark compact />
        <SidebarNavContent
          activeRoute={activeRoute}
          onSelectRoute={handleSelect}
          compact
        />
      </aside>

      {/* Mobile slide-over navigation drawer (< 768px) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-primary-950/45 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />

          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            className="relative z-10 flex h-full w-[264px] max-w-[85vw] flex-col border-r border-border-default bg-surface shadow-modal"
          >
            <div className="flex items-center justify-between pr-3">
              <div className="flex-1 min-w-0">
                <BrandMark />
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors duration-150 hover:bg-subtle hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <SidebarNavContent
              activeRoute={activeRoute}
              onSelectRoute={handleSelect}
            />
          </aside>
        </div>
      )}
    </>
  );
}
