import { Loader2 } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { useAuth } from './context/AuthContext';
import { AcceptInviteFlow } from './components/AcceptInviteFlow';
import { ForgotPasswordFlow } from './components/ForgotPasswordFlow';
import { LoginForm } from './components/LoginForm';
import { RegisterShopFlow } from './components/RegisterShopFlow';
import { ShopSelectorScreen } from './components/ShopSelectorScreen';

export function AuthPortal() {
  const { t } = useTranslation();
  const { authLoading, workspaceMode, authScreen } = useAuth();

  if (authLoading) {
    return (
      <div
        role="status"
        className="flex min-h-screen flex-col items-center justify-center gap-3 bg-canvas text-text-secondary"
      >
        <Loader2 className="h-7 w-7 animate-spin text-primary-600" aria-hidden="true" />
        <p className="text-sm font-medium">{t('common.loading')}</p>
      </div>
    );
  }

  if (workspaceMode === 'shop-select') {
    return <ShopSelectorScreen />;
  }

  if (authScreen === 'register') {
    return <RegisterShopFlow />;
  }
  if (authScreen === 'forgot-password') {
    return <ForgotPasswordFlow />;
  }
  if (authScreen === 'accept-invite') {
    return <AcceptInviteFlow />;
  }

  return <LoginForm />;
}
