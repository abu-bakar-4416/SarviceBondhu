import { ArrowLeftRight, Globe, LogIn, LogOut, Menu, Plus, Wrench } from 'lucide-react';
import { useAuth } from '../../features/auth/context/AuthContext';
import { useTranslation } from '../../i18n';
import { ThemeToggle } from '../theme/ThemeToggle';
import { Button } from '../ui';

export interface TopbarProps {
  pageTitle: string;
  onOpenMobileMenu: () => void;
  onNewJobClick: () => void;
}

export function Topbar({
  pageTitle,
  onOpenMobileMenu,
  onNewJobClick,
}: TopbarProps) {
  const { locale, setLocale, t } = useTranslation();
  const {
    workspaceMode,
    activeShop,
    userProfile,
    shops,
    openAuthScreen,
    openShopSwitcher,
    signOut,
  } = useAuth();

  const nextLocale = locale === 'bn' ? 'en' : 'bn';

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
    <header className="sticky top-0 z-30 flex min-h-[72px] shrink-0 items-center justify-between gap-2 border-b border-border-default/80 bg-surface/88 px-3 py-2 shadow-[0_12px_35px_-30px_rgba(8,20,38,0.55)] backdrop-blur-xl sm:gap-3 sm:px-6 lg:px-8">
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label={t('nav.openMenuAriaLabel')}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border-default bg-surface text-text-secondary shadow-xs transition-colors duration-150 hover:bg-canvas hover:text-text-primary md:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        {/* Brand icon on tablet alongside current page title */}
        <div
          className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-600 to-accent-600 text-white shadow-sm sm:flex md:hidden"
          aria-hidden="true"
        >
          <Wrench className="h-4.5 w-4.5 stroke-[1.75]" />
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="truncate text-[15px] font-semibold text-text-primary sm:text-lg">
              {pageTitle}
            </p>
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
        <button
          type="button"
          onClick={() => setLocale(nextLocale)}
          title={t('settings.languageCard.selectorLabel')}
          aria-label={`${t('settings.languageCard.selectorLabel')}: ${nextLocale === 'bn' ? t('common.bengali') : t('common.english')}`}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border-default bg-surface px-2 text-xs font-semibold text-text-secondary shadow-xs transition-colors duration-150 hover:bg-subtle hover:text-text-primary sm:px-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          <Globe className="hidden h-3.5 w-3.5 text-primary-600 sm:block" aria-hidden="true" />
          <span className="whitespace-nowrap">{locale === 'bn' ? 'EN' : 'বাংলা'}</span>
        </button>
        <ThemeToggle className="min-h-10 px-2.5 sm:min-h-11 sm:px-3" />
        {(!isLive || activeShop?.member_role !== 'technician') && (
          <Button
            variant="primary"
            size="md"
            aria-label={t('topbar.newJobButton')}
            leftIcon={<Plus className="h-4 w-4 stroke-[2]" aria-hidden="true" />}
            onClick={onNewJobClick}
            className="min-h-10 px-2.5 sm:min-h-11 sm:px-4"
          >
            <span className="hidden sm:inline">{t('topbar.newJobButton')}</span>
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
                aria-label={t('auth.switchShop')}
                onClick={openShopSwitcher}
                leftIcon={<ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />}
                className="px-2.5 md:px-3.5"
              >
                {t('auth.switchShop')}
              </Button>
            )}

            <Button
              variant="ghost"
              size="sm"
              aria-label={t('auth.signOut')}
              onClick={() => void signOut()}
              leftIcon={<LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
              className="px-2 sm:px-3.5"
            >
              <span className="hidden sm:inline">{t('auth.signOut')}</span>
            </Button>
          </div>
        ) : (
          <div
            className="flex items-center gap-1.5 sm:gap-2 sm:border-l sm:border-border-default sm:pl-3"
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
              aria-label={t('auth.openAuthPreview')}
              onClick={() => openAuthScreen('login')}
              leftIcon={<LogIn className="h-3.5 w-3.5" aria-hidden="true" />}
              className="px-2.5 sm:px-3.5"
            >
              <span className="hidden sm:inline">{t('auth.openAuthPreview')}</span>
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
