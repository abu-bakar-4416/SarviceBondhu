import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowRight, KeyRound, LogIn, UserPlus } from 'lucide-react';
import { Button, Input } from '../../../components/ui';
import { useTranslation } from '../../../i18n';
import { resolveAuthErrorMessage, signInWithMobilePassword } from '../../../services';
import { isValidBdMobile, normalizeBdPhone } from '../../customers/utils/phone';
import { useAuth } from '../context/AuthContext';
import { AuthLayout } from './AuthLayout';
import { PasswordField } from './PasswordField';

export function LoginForm() {
  const { t } = useTranslation();
  const { setAuthScreen } = useAuth();

  const [mobileInput, setMobileInput] = useState('');
  const [password, setPassword] = useState('');
  const [mobileError, setMobileError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitError(null);

    const normalized = normalizeBdPhone(mobileInput);
    let hasError = false;

    if (!isValidBdMobile(normalized)) {
      setMobileError(t('validation.invalidBdMobile'));
      hasError = true;
    } else {
      setMobileError(null);
    }

    if (password.length < 8) {
      setPasswordError(t('validation.passwordMinLength'));
      hasError = true;
    } else {
      setPasswordError(null);
    }

    if (hasError) return;

    setLoading(true);
    try {
      await signInWithMobilePassword(normalized, password);
      // AuthProvider listens to onAuthStateChange and resolves rpc_get_my_shops()
      setPassword('');
    } catch (err) {
      setSubmitError(resolveAuthErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title={t('auth.signInTitle')} subtitle={t('auth.signInSubtitle')}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {submitError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-danger-border bg-danger-bg px-3.5 py-3 text-xs font-medium text-danger-text"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{submitError}</span>
          </div>
        )}

        <Input
          label={t('auth.mobileNumberLabel')}
          leftAddon="+88"
          value={mobileInput}
          onChange={(e) => {
            setMobileInput(e.target.value);
            if (mobileError) setMobileError(null);
          }}
          placeholder={t('auth.mobilePlaceholder')}
          inputMode="tel"
          autoComplete="tel-national"
          required
          error={mobileError ?? undefined}
          className="h-11 sm:h-10 tabular-nums"
        />

        <PasswordField
          label={t('auth.passwordLabel')}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (passwordError) setPasswordError(null);
          }}
          autoComplete="current-password"
          required
          error={passwordError ?? undefined}
        />

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setAuthScreen('forgot-password')}
            className="text-xs font-medium text-primary-700 hover:text-primary-800 hover:underline focus-visible:outline-2 focus-visible:outline-primary-600 rounded px-1 py-0.5"
          >
            {t('auth.forgotPassword')}
          </button>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          fullWidth
          loading={loading}
          leftIcon={<LogIn className="h-4 w-4" aria-hidden="true" />}
        >
          {loading ? t('auth.signingIn') : t('auth.signInButton')}
        </Button>
      </form>

      <div className="mt-6 border-t border-border-default pt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Button
          type="button"
          variant="secondary"
          size="md"
          fullWidth
          leftIcon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
          onClick={() => setAuthScreen('register')}
        >
          {t('auth.registerShopLink')}
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="md"
          fullWidth
          leftIcon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
          rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => setAuthScreen('accept-invite')}
        >
          {t('auth.acceptInviteLink')}
        </Button>
      </div>
    </AuthLayout>
  );
}
