import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Info,
  KeyRound,
  Send,
} from 'lucide-react';
import { Button, Input } from '../../../components/ui';
import { useTranslation } from '../../../i18n';
import {
  completeAccountSetup,
  requestOtp,
  resolveAuthErrorMessage,
  verifyOtp,
  type VerifyOtpResponse,
} from '../../../services';
import { isValidBdMobile, normalizeBdPhone } from '../../customers/utils/phone';
import { useAuth } from '../context/AuthContext';
import { getInviteQueryPrefill } from '../types/auth.types';
import { AuthLayout } from './AuthLayout';
import { OtpVerificationStep } from './OtpVerificationStep';
import { PasswordField } from './PasswordField';

type ResetStage = 'mobile' | 'verify-otp' | 'new-password' | 'success';

export function ForgotPasswordFlow() {
  const { t } = useTranslation();
  const { setAuthScreen } = useAuth();

  const urlPrefill =
    typeof window !== 'undefined'
      ? getInviteQueryPrefill(window.location.search)
      : { invitationId: '', mobileNumber: '', isInitialSetup: false };

  const [stage, setStage] = useState<ResetStage>('mobile');
  const [mobileInput, setMobileInput] = useState(urlPrefill.mobileNumber);
  const [otpMeta, setOtpMeta] = useState<{
    maskedMobile: string;
    ttlMinutes: number;
    cooldownSeconds: number;
  } | null>(null);
  const [verifiedProof, setVerifiedProof] = useState<VerifyOtpResponse | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const normalizedMobile = normalizeBdPhone(mobileInput);

  const handleRequestOtp = async (event?: FormEvent): Promise<boolean> => {
    event?.preventDefault();
    setSubmitError(null);

    if (!isValidBdMobile(normalizedMobile)) {
      setFieldErrors({ mobileNumber: t('validation.invalidBdMobile') });
      return false;
    }
    setFieldErrors({});

    setLoading(true);
    try {
      const res = await requestOtp({
        mobileNumber: normalizedMobile,
        purpose: 'password_reset',
      });
      setOtpMeta({
        maskedMobile: res.maskedMobile,
        ttlMinutes: res.ttlMinutes,
        cooldownSeconds: res.cooldownSeconds,
      });
      setStage('verify-otp');
      return true;
    } catch (err) {
      setSubmitError(resolveAuthErrorMessage(err, t));
      return false;
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (otpCode: string) => {
    setSubmitError(null);
    setLoading(true);
    try {
      const res = await verifyOtp({
        mobileNumber: normalizedMobile,
        purpose: 'password_reset',
        otpCode,
      });
      setVerifiedProof(res);
      setStage('new-password');
    } catch (err) {
      setSubmitError(resolveAuthErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  };

  const handleSaveNewPassword = async (event: FormEvent) => {
    event.preventDefault();
    if (!verifiedProof) return;

    setSubmitError(null);
    const errs: Record<string, string> = {};
    if (newPassword.length < 8) {
      errs.newPassword = t('validation.passwordMinLength');
    }
    if (newPassword !== confirmPassword) {
      errs.confirmPassword = t('auth.errors.passwordMismatch');
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }
    setFieldErrors({});

    setLoading(true);
    try {
      await completeAccountSetup({
        mode: 'password_reset',
        mobileNumber: normalizedMobile,
        verificationToken: verifiedProof.verificationToken,
        newPassword,
      });
      setVerifiedProof(null);
      setNewPassword('');
      setConfirmPassword('');
      setStage('success');
    } catch (err) {
      setSubmitError(resolveAuthErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  };

  const currentStep =
    stage === 'mobile' ? 1 : stage === 'verify-otp' ? 2 : 3;

  return (
    <AuthLayout
      title={t('auth.forgotPasswordTitle')}
      subtitle={t('auth.forgotPasswordSubtitle')}
    >
      {urlPrefill.isInitialSetup && stage !== 'success' && (
        <div
          role="status"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-info-border bg-info-bg px-3.5 py-3 text-xs text-info-text"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="leading-5">{t('auth.initialSetupBanner')}</p>
        </div>
      )}

      <div className="mb-4 flex items-center justify-between text-xs font-medium text-text-muted">
        <span>{t('auth.stepLabel', { current: currentStep, total: 3 })}</span>
        <div className="flex gap-1.5" aria-hidden="true">
          {[1, 2, 3].map((step) => (
            <span
              key={step}
              className={`h-1.5 w-7 rounded-full ${
                step <= currentStep ? 'bg-primary-600' : 'bg-border-default'
              }`}
            />
          ))}
        </div>
      </div>

      {submitError && stage !== 'verify-otp' && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-danger-border bg-danger-bg px-3.5 py-3 text-xs font-medium text-danger-text"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}

      {stage === 'mobile' && (
        <form onSubmit={handleRequestOtp} className="space-y-4" noValidate>
          <Input
            label={t('auth.mobileNumberLabel')}
            leftAddon="+88"
            value={mobileInput}
            onChange={(e) => {
              setMobileInput(e.target.value);
              if (fieldErrors.mobileNumber) setFieldErrors({});
            }}
            placeholder={t('auth.mobilePlaceholder')}
            inputMode="tel"
            autoComplete="tel-national"
            required
            error={fieldErrors.mobileNumber}
            className="h-11 sm:h-10 tabular-nums"
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            loading={loading}
            leftIcon={<Send className="h-4 w-4" aria-hidden="true" />}
          >
            {t('auth.sendOtpButton')}
          </Button>
        </form>
      )}

      {stage === 'verify-otp' && otpMeta && (
        <OtpVerificationStep
          maskedMobile={otpMeta.maskedMobile}
          ttlMinutes={otpMeta.ttlMinutes}
          initialCooldownSeconds={otpMeta.cooldownSeconds}
          loading={loading}
          resending={loading}
          errorMessage={submitError}
          onVerify={handleVerifyOtp}
          onResend={() => handleRequestOtp()}
          onBack={() => {
            setSubmitError(null);
            setVerifiedProof(null);
            setStage('mobile');
          }}
        />
      )}

      {stage === 'new-password' && (
        <form onSubmit={handleSaveNewPassword} className="space-y-4" noValidate>
          <PasswordField
            label={t('auth.newPasswordLabel')}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            autoComplete="new-password"
            required
            showStrengthHint
            error={fieldErrors.newPassword}
          />

          <PasswordField
            label={t('auth.confirmPasswordLabel')}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            required
            error={fieldErrors.confirmPassword}
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            loading={loading}
            leftIcon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
          >
            {t('common.save')}
          </Button>
        </form>
      )}

      {stage === 'success' && (
        <div role="status" className="space-y-4 py-2 text-center">
          <CheckCircle2
            className="mx-auto h-10 w-10 text-success-text"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-text-primary">
            {t('auth.resetPasswordSuccess')}
          </p>
          <Button
            type="button"
            variant="primary"
            size="lg"
            fullWidth
            onClick={() => setAuthScreen('login')}
          >
            {t('auth.backToLogin')}
          </Button>
        </div>
      )}

      {stage !== 'success' && (
        <div className="mt-6 border-t border-border-default pt-4 text-center">
          <button
            type="button"
            onClick={() => {
              setVerifiedProof(null);
              setNewPassword('');
              setConfirmPassword('');
              setAuthScreen('login');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary-700 hover:underline focus-visible:outline-2 focus-visible:outline-primary-600 rounded px-1 py-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            {t('auth.backToLogin')}
          </button>
        </div>
      )}
    </AuthLayout>
  );
}
