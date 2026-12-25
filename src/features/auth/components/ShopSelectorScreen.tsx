import {
  AlertCircle,
  ArrowRight,
  Building2,
  Globe,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { Badge, Button, Card, CardContent } from '../../../components/ui';
import { SUPPORTED_LOCALES, useTranslation } from '../../../i18n';
import { cn } from '../../../utils/cn';
import { formatPhoneNumber } from '../../../utils/formatters';
import { useAuth } from '../context/AuthContext';

export function ShopSelectorScreen() {
  const { locale, setLocale, t } = useTranslation();
  const {
    userProfile,
    shops,
    shopsError,
    authLoading,
    selectShop,
    refreshSessionAndShops,
    openAuthScreen,
    signOut,
  } = useAuth();

  const roleLabel = (role: 'owner' | 'manager' | 'technician') => {
    if (role === 'owner') return t('roles.owner');
    if (role === 'manager') return t('roles.manager');
    return t('roles.technician');
  };

  return (
    <div className="min-h-screen bg-canvas text-text-primary px-4 py-8 sm:px-6">
      <div className="mx-auto w-full max-w-2xl space-y-6">
        {/* Top Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold text-text-primary sm:text-2xl">
              {t('auth.selectShopTitle')}
            </h1>
            <p className="mt-1 text-sm text-text-secondary">
              {userProfile ? (
                <>
                  {userProfile.full_name} ·{' '}
                  <span className="tabular-nums">
                    {formatPhoneNumber(userProfile.mobile_number, { locale })}
                  </span>
                </>
              ) : (
                t('auth.selectShopSubtitle')
              )}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div
              className="inline-flex items-center gap-1 rounded-lg border border-border-default bg-surface p-1"
              role="group"
              aria-label={t('settings.languageCard.selectorLabel')}
            >
              <Globe
                className="ml-1.5 mr-0.5 h-3.5 w-3.5 text-text-muted"
                aria-hidden="true"
              />
              {SUPPORTED_LOCALES.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  aria-pressed={locale === loc}
                  onClick={() => setLocale(loc)}
                  className={cn(
                    'rounded-md px-2 py-1 text-xs font-semibold transition-colors',
                    locale === loc
                      ? 'bg-primary-600 text-white'
                      : 'text-text-secondary hover:bg-canvas'
                  )}
                >
                  {loc === 'bn' ? t('common.bengali') : t('common.english')}
                </button>
              ))}
            </div>

            <Button
              variant="secondary"
              size="sm"
              leftIcon={<LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => void signOut()}
            >
              {t('auth.signOut')}
            </Button>
          </div>
        </div>

        {shopsError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-xs font-medium text-danger-text"
          >
            <span className="inline-flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {shopsError}
            </span>
            <Button
              variant="secondary"
              size="sm"
              loading={authLoading}
              onClick={() => void refreshSessionAndShops()}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              {t('common.retry')}
            </Button>
          </div>
        )}

        {shops.length === 0 ? (
          <Card>
            <CardContent className="space-y-4 p-2 text-center sm:p-4">
              <Building2
                className="mx-auto h-10 w-10 text-text-muted"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-text-primary">
                  {t('auth.noActiveShopTitle')}
                </h2>
                <p className="mx-auto max-w-md text-sm text-text-secondary">
                  {t('auth.noActiveShopBody')}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <Button
                  variant="primary"
                  size="md"
                  leftIcon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => openAuthScreen('register')}
                >
                  {t('auth.registerShopLink')}
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => openAuthScreen('accept-invite')}
                >
                  {t('auth.acceptInviteLink')}
                </Button>
                <Button
                  variant="ghost"
                  size="md"
                  loading={authLoading}
                  leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => void refreshSessionAndShops()}
                >
                  {t('auth.refreshShops')}
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {shops.map((shop) => {
              const disabled = !shop.is_accessible;
              return (
                <Card
                  key={shop.member_id}
                  className={cn(
                    'transition-colors',
                    disabled
                      ? 'bg-subtle/70 opacity-75'
                      : 'hover:border-primary-600/50'
                  )}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-base font-semibold text-text-primary">
                          {shop.shop_name}
                        </h2>
                        <Badge variant={shop.member_role === 'owner' ? 'primary' : 'info'}>
                          {roleLabel(shop.member_role)}
                        </Badge>
                        {shop.member_role === 'technician' &&
                          shop.can_collect_payment && (
                            <Badge variant="success">
                              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                              {t('auth.canCollectPaymentBadge')}
                            </Badge>
                          )}
                      </div>

                      {disabled && (
                        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-danger-text">
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          {t('auth.shopDisabledLabel')}
                        </p>
                      )}
                    </div>

                    <Button
                      variant={disabled ? 'secondary' : 'primary'}
                      size="md"
                      disabled={disabled}
                      rightIcon={
                        disabled ? (
                          <Lock className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        )
                      }
                      onClick={() => selectShop(shop.organization_id)}
                    >
                      {t('auth.enterShopButton')}
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
