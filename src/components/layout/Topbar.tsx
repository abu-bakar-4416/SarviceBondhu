import { ArrowLeftRight, LogIn, LogOut, Menu, Plus, Wrench } from 'lucide-react';
import { useAuth } from '../../features/auth/context/AuthContext';
import { useTranslation } from '../../i18n';
import { Button } from '../ui';

export interface TopbarProps {
  pageTitle: string;
  pagePath: string;
  onOpenMobileMenu: () => void;
  onNewJobClick: () => void;
}

export function Topbar({
  pageTitle,
  pagePath,
  onOpenMobileMenu,
  onNewJobClick,
}: TopbarProps) {
  const { t } = useTranslation();
  const {
    workspaceMode,
    activeShop,
    userProfile,
    shops,
    openAuthScreen,
    openShopSwitcher,
    signOut,
  } = useAuth();

  const isLive = workspaceMode === 'live' && Boolean(activeShop);
  const accessibleShopCount = shops.filter((s) => s.is_accessible).length;

  const roleDisplay = isLive && activeShop
    ? activeShop.member_role === 'owner'
      ? t('roles.owner')
      : activeShop.member_role === 'manager'
        ? t('roles.manager')
        : t('roles.technician')
    : t('topbar.roleOwnerLabel');

  const displayName = isLive
    ? userProfile?.full_name || activeShop?.shop_name || 'ServiceBondhu'
    : t('topbar.roleOwnerLabel');

  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'SB';

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border-default bg-surface px-4 sm:px-6 lg:px-8">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label={t('nav.openMenuAriaLabel')}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border-default bg-surface text-text-secondary transition-colors duration-150 hover:bg-canvas hover:text-text-primary md:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        {/* Mobile brand icon alongside current page title */}
        <div
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-800 text-white md:hidden"
          aria-hidden="true"
        >
          <Wrench className="h-4 w-4 stroke-[1.75]" />
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-base font-semibold text-text-primary sm:text-lg">
              {pageTitle}
            </h1>
            <span className="hidden sm:inline-block rounded-md bg-subtle px-2 py-0.5 text-[11px] font-medium text-text-muted">
              {pagePath}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {(!isLive || activeShop?.member_role !== 'technician') && (
          <Button
            variant="primary"
            size="md"
            leftIcon={<Plus className="h-4 w-4 stroke-[2]" aria-hidden="true" />}
            onClick={onNewJobClick}
          >
            {t('topbar.newJobButton')}
          </Button>
        )}

        {isLive ? (
          <div className="flex items-center gap-2 border-l border-border-default pl-2.5 sm:pl-3">
            <div
              className="hidden sm:flex items-center gap-2.5"
              aria-label={t('topbar.workspaceProfileAriaLabel')}
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-50 text-xs font-semibold text-primary-800 border border-primary-600/20">
                {initials}
              </div>
              <div className="hidden lg:block leading-tight">
                <p className="max-w-[140px] truncate text-xs font-semibold text-text-primary">
                  {activeShop?.shop_name}
                </p>
                <p className="text-[11px] text-text-muted">{roleDisplay}</p>
              </div>
            </div>

            {accessibleShopCount > 1 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={openShopSwitcher}
                leftIcon={<ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />}
                className="hidden md:inline-flex"
              >
                {t('auth.switchShop')}
              </Button>
            )}

            <Button
              variant="ghost"
              size="sm"
              onClick={() => void signOut()}
              leftIcon={<LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              <span className="hidden sm:inline">{t('auth.signOut')}</span>
            </Button>
          </div>
        ) : (
          <div
            className="flex items-center gap-2 border-l border-border-default pl-2.5 sm:pl-3"
            aria-label={t('topbar.workspaceProfileAriaLabel')}
          >
            <div className="hidden md:flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-50 text-xs font-semibold text-primary-800 border border-primary-600/20">
                SB
              </div>
              <div className="hidden lg:block leading-tight">
                <p className="text-xs font-semibold text-text-primary">
                  {t('topbar.roleOwnerLabel')}
                </p>
                <p className="text-[11px] text-text-muted">
                  {t('topbar.previewBadge')}
                </p>
              </div>
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => openAuthScreen('login')}
              leftIcon={<LogIn className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              <span className="hidden sm:inline">{t('auth.openAuthPreview')}</span>
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
