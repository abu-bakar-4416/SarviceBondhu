import { useEffect, useRef } from 'react';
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
        'flex h-[72px] shrink-0 items-center border-b border-white/10',
        compact ? 'justify-center px-2 lg:justify-start lg:px-5' : 'px-5'
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-500 via-primary-600 to-accent-600 text-white shadow-[0_12px_28px_-12px_rgba(47,125,246,0.9)] ring-1 ring-white/20"
          aria-hidden="true"
        >
          <Wrench className="h-4.5 w-4.5 stroke-[1.75]" />
        </div>
        <div className={cn('min-w-0', compact && 'hidden lg:block')}>
          <span className="block truncate text-[15px] font-semibold tracking-tight text-white">
            {t('app.name')}
          </span>
          <span className="block truncate text-[11px] font-medium text-slate-300">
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
      aria-label={label}
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        'group relative flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
        compact && 'justify-center px-0 lg:justify-start lg:px-3',
        isActive
          ? 'bg-white text-[#0b1f3a] shadow-[0_12px_28px_-18px_rgba(255,255,255,0.75)]'
          : 'text-slate-200 hover:bg-white/10 hover:text-white'
      )}
    >
      <Icon
        className={cn(
          'h-[18px] w-[18px] shrink-0 stroke-[1.75] transition-colors duration-150',
          isActive
            ? 'text-primary-700'
            : 'text-slate-400 group-hover:text-white'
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

      <div className="mt-6 border-t border-white/10 pt-4">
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
            'mt-4 rounded-2xl border border-white/10 bg-white/[0.07] px-3 py-3 space-y-2.5 backdrop-blur',
            compact && 'hidden lg:block'
          )}
        >
          <div>
            <p className="truncate text-xs font-semibold text-white">
              {isLive ? activeShop?.shop_name : t('app.demoCenterName')}
            </p>
            <p className="truncate text-[11px] text-slate-300">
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
            className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-2.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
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
  const { t } = useTranslation();
  const mobileCloseRef = useRef<HTMLButtonElement>(null);
  const mobilePanelRef = useRef<HTMLElement>(null);
  const onCloseMobileRef = useRef(onCloseMobile);
  onCloseMobileRef.current = onCloseMobile;

  useEffect(() => {
    if (!mobileOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseMobileRef.current();
        return;
      }

      if (event.key !== 'Tab' || !mobilePanelRef.current) return;
      const focusable = Array.from(
        mobilePanelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => element.offsetParent !== null || element === document.activeElement);
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => mobileCloseRef.current?.focus(), 0);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused?.isConnected) previouslyFocused.focus?.();
    };
  }, [mobileOpen]);

  const handleSelect = (route: NavRouteId) => {
    onSelectRoute(route);
    onCloseMobile();
  };

  return (
    <>
      {/* Tablet (72px icon rail) & Desktop (240px full sidebar) */}
      <aside
        aria-label={t('nav.primaryAriaLabel')}
        className="sticky top-0 hidden h-dvh md:flex md:w-[76px] lg:w-[252px] shrink-0 flex-col border-r border-primary-900 bg-[linear-gradient(180deg,#0b1f3a_0%,#081426_58%,#07111f_100%)] shadow-[18px_0_45px_-35px_rgba(8,20,38,0.8)]"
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
            className="animate-sb-fade-in fixed inset-0 bg-primary-950/60 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />

          <aside
            ref={mobilePanelRef}
            role="dialog"
            aria-modal="true"
            aria-label={t('nav.mobileAriaLabel')}
            className="animate-sb-nav-in relative z-10 flex h-full w-[280px] max-w-[88vw] flex-col border-r border-primary-900 bg-[linear-gradient(180deg,#0b1f3a_0%,#081426_58%,#07111f_100%)] shadow-modal"
          >
            <div className="flex items-center justify-between pr-3">
              <div className="flex-1 min-w-0">
                <BrandMark />
              </div>
              <button
                ref={mobileCloseRef}
                type="button"
                onClick={onCloseMobile}
                aria-label={t('nav.closeMenuAriaLabel')}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-300 transition-colors duration-150 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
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
