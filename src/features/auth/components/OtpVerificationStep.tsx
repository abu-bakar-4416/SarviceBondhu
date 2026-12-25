import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react';
import { Button, Input } from '../../../components/ui';
import { useTranslation } from '../../../i18n';
import { toAsciiDigits } from '../../../utils/formatters';

export interface OtpVerificationStepProps {
  maskedMobile: string;
  ttlMinutes: number;
  initialCooldownSeconds: number;
  loading: boolean;
  resending: boolean;
  errorMessage: string | null;
  onVerify: (otpCode: string) => Promise<void>;
  onResend: () => Promise<boolean>;
  onBack: () => void;
}

export function OtpVerificationStep({
  maskedMobile,
  ttlMinutes,
  initialCooldownSeconds,
  loading,
  resending,
  errorMessage,
  onVerify,
  onResend,
  onBack,
}: OtpVerificationStepProps) {
  const { t } = useTranslation();
  const [otpCode, setOtpCode] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(initialCooldownSeconds);

  useEffect(() => {
    setCooldown(initialCooldownSeconds);
  }, [initialCooldownSeconds]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const cleaned = toAsciiDigits(otpCode).replace(/\D/g, '');
    if (!/^\d{4,8}$/.test(cleaned)) {
      setLocalError(t('validation.requiredField'));
      return;
    }
    setLocalError(null);
    await onVerify(cleaned);
  };

  const handleResendClick = async () => {
    if (cooldown > 0 || resending) return;
    setLocalError(null);
    const ok = await onResend();
    if (ok) {
      setOtpCode('');
      setCooldown(initialCooldownSeconds || 60);
    }
  };

  const visibleError = localError ?? errorMessage;

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div
        role="status"
        className="flex items-start gap-2.5 rounded-xl border border-info-border bg-info-bg px-3.5 py-3 text-xs text-info-text"
      >
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p className="leading-5">
          {t('auth.otpSentNotice', {
            mobile: maskedMobile,
            minutes: ttlMinutes,
          })}
        </p>
      </div>

      <Input
        label={t('auth.otpCodeLabel')}
        value={otpCode}
        onChange={(e) => {
          const digits = toAsciiDigits(e.target.value).replace(/\D/g, '').slice(0, 6);
          setOtpCode(digits);
          if (localError) setLocalError(null);
        }}
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="• • • • • •"
        maxLength={6}
        required
        autoFocus
        error={visibleError ?? undefined}
        className="h-12 text-center text-lg font-semibold tracking-[0.45em] tabular-nums"
      />

      <Button
        type="submit"
        variant="primary"
        size="lg"
        fullWidth
        loading={loading}
        leftIcon={<ShieldCheck className="h-4 w-4" aria-hidden="true" />}
      >
        {t('auth.verifyOtpButton')}
      </Button>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text-primary focus-visible:outline-2 focus-visible:outline-primary-600 rounded px-1 py-1"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {t('auth.changeNumberButton')}
        </button>

        {cooldown > 0 ? (
          <span className="text-xs font-medium text-text-muted tabular-nums">
            {t('auth.resendOtpAfter', { seconds: cooldown })}
          </span>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            loading={resending}
            onClick={handleResendClick}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            {t('auth.resendOtpButton')}
          </Button>
        )}
      </div>
    </form>
  );
}
