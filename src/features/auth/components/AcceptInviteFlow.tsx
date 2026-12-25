import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Info,
  Send,
  UserCheck,
} from 'lucide-react';
import { Button, Input } from '../../../components/ui';
import { useTranslation } from '../../../i18n';
import {
  acceptStaffInvitation,
  requestOtp,
  resolveAuthErrorMessage,
  signInWithMobilePassword,
  verifyOtp,
  type VerifyOtpResponse,
} from '../../../services';
import { isValidBdMobile, normalizeBdPhone } from '../../customers/utils/phone';
import { useAuth } from '../context/AuthContext';
import { getInviteQueryPrefill } from '../types/auth.types';
import { AuthLayout } from './AuthLayout';
import { OtpVerificationStep } from './OtpVerificationStep';
import { PasswordField } from './PasswordField';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type InviteStage = 'request' | 'verify-otp' | 'complete' | 'success';

export function AcceptInviteFlow() {
  const { t } = useTranslation();
  const { session, refreshSessionAndShops, setAuthScreen } = useAuth();

  const prefill =
    typeof window !== 'undefined'
      ? getInviteQueryPrefill(window.location.search)
      : { invitationId: '', mobileNumber: '', isInitialSetup: false };

  const [stage, setStage] = useState<InviteStage>('request');
  const [invitationId, setInvitationId] = useState(prefill.invitationId);
  const [mobileInput, setMobileInput] = useState(prefill.mobileNumber);

  const [otpMeta, setOtpMeta] = useState<{
    maskedMobile: string;
    ttlMinutes: number;
    cooldownSeconds: number;
  } | null>(null);
  const [verifiedProof, setVerifiedProof] = useState<VerifyOtpResponse | null>(null);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const normalizedMobile = normalizeBdPhone(mobileInput);

  const validateRequest = (): boolean => {
    const errs: Record<string, string> = {};
    if (!UUID_REGEX.test(invitationId.trim())) {
      errs.invitationId = t('auth.errors.invalidInvitationId');
    }
    if (!isValidBdMobile(normalizedMobile)) {
      errs.mobileNumber = t('validation.invalidBdMobile');
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleRequestOtp = async (event?: FormEvent): Promise<boolean> => {
    event?.preventDefault();
    setSubmitError(null);
    if (!validateRequest()) return false;

    setLoading(true);
    try {
      const res = await requestOtp({
        mobileNumber: normalizedMobile,
        purpose: 'staff_invitation',
        invitationId: invitationId.trim(),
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
        purpose: 'staff_invitation',
        otpCode,
        invitationId: invitationId.trim(),
      });
      setVerifiedProof(res);
      setStage('complete');
    } catch (err) {
      setSubmitError(resolveAuthErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptInvite = async (event: FormEvent) => {
    event.preventDefault();
    if (!verifiedProof) return;

    setSubmitError(null);
    const errs: Record<string, string> = {};
    const needsNewPassword =
      !verifiedProof.accountExists || verifiedProof.requiresPasswordSetup;

    if (needsNewPassword) {
      if (password.length < 8) {
        errs.password = t('validation.passwordMinLength');
      }
      if (password !== confirmPassword) {
        errs.confirmPassword = t('auth.errors.passwordMismatch');
      }
    } else if (!session?.access_token && password.length < 8) {
      errs.password = t('validation.passwordMinLength');
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }
    setFieldErrors({});

    setLoading(true);
    try {
      await acceptStaffInvitation(
        {
          invitationId: invitationId.trim(),
          mobileNumber: normalizedMobile,
          verificationToken: verifiedProof.verificationToken,
          ...(password ? { password } : {}),
        },
        session?.access_token ? { accessToken: session.access_token } : undefined
      );

      setVerifiedProof(null);

      if (session?.access_token) {
        await refreshSessionAndShops();
      } else {
        await signInWithMobilePassword(normalizedMobile, password);
      }

      setPassword('');
      setConfirmPassword('');
      setStage('success');
    } catch (err) {
      setSubmitError(resolveAuthErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  };

  const currentStep =
    stage === 'request' ? 1 : stage === 'verify-otp' ? 2 : 3;

  return (
    <AuthLayout
      title={t('auth.acceptInviteTitle')}
      subtitle={t('auth.acceptInviteSubtitle')}
    >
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

      {stage === 'request' && (
        <form onSubmit={handleRequestOtp} className="space-y-4" noValidate>
          <Input
            label={t('auth.invitationIdLabel')}
            value={invitationId}
            onChange={(e) => {
              setInvitationId(e.target.value);
              if (fieldErrors.invitationId) setFieldErrors({});
            }}
            placeholder={t('auth.invitationIdPlaceholder')}
            required
            error={fieldErrors.invitationId}
            className="h-11 sm:h-10 font-mono text-xs"
          />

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
            setStage('request');
          }}
        />
      )}

      {stage === 'complete' && verifiedProof && (
        <form onSubmit={handleAcceptInvite} className="space-y-4" noValidate>
          {verifiedProof.accountExists && !verifiedProof.requiresPasswordSetup && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-info-border bg-info-bg px-3.5 py-3 text-xs text-info-text"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="leading-5">{t('auth.existingAccountNotice')}</p>
            </div>
          )}

          {(!verifiedProof.accountExists ||
            verifiedProof.requiresPasswordSetup) ? (
            <>
              <PasswordField
                label={t('auth.newPasswordLabel')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                required
                showStrengthHint
                error={fieldErrors.password}
              />
              <PasswordField
                label={t('auth.confirmPasswordLabel')}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                required
                error={fieldErrors.confirmPassword}
              />
            </>
          ) : (
            !session?.access_token && (
              <PasswordField
                label={t('auth.existingPasswordLabel')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                error={fieldErrors.password}
              />
            )
          )}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            loading={loading}
            leftIcon={<UserCheck className="h-4 w-4" aria-hidden="true" />}
          >
            {t('auth.acceptInviteButton')}
          </Button>
        </form>
      )}

      {stage === 'success' && (
        <div role="status" className="space-y-4 py-2 text-center">
          <CheckCircle2
            className="mx-auto h-10 w-10 text-success-text"
            aria-hidden="true"
          />
          <p className="text-sm font-semibold text-text-primary">
            {t('auth.inviteAcceptedSuccess')}
          </p>
        </div>
      )}

      <div className="mt-6 border-t border-border-default pt-4 text-center">
        <button
          type="button"
          onClick={() => {
            setVerifiedProof(null);
            setPassword('');
            setConfirmPassword('');
            setAuthScreen('login');
          }}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-primary-700 hover:underline focus-visible:outline-2 focus-visible:outline-primary-600 rounded px-1 py-1"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {t('auth.backToLogin')}
        </button>
      </div>
    </AuthLayout>
  );
}
