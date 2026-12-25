import { useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input } from '../../../components/ui';
import { useTranslation } from '../../../i18n';

export interface PasswordFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'rightAddon'> {
  label: string;
  error?: string;
  helperText?: string;
  showStrengthHint?: boolean;
}

export function PasswordField({
  label,
  error,
  helperText,
  showStrengthHint = false,
  value = '',
  required,
  ...props
}: PasswordFieldProps) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);

  const stringVal = typeof value === 'string' ? value : String(value ?? '');
  const meetsMinLength = stringVal.length >= 8;

  const computedHelper =
    helperText ??
    (showStrengthHint
      ? meetsMinLength
        ? `✓ ${t('auth.passwordRuleHint')}`
        : t('auth.passwordRuleHint')
      : undefined);

  return (
    <Input
      type={visible ? 'text' : 'password'}
      label={label}
      value={value}
      required={required}
      error={error}
      helperText={computedHelper}
      className="h-11 sm:h-10"
      rightAddon={
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? t('auth.hidePassword') : t('auth.showPassword')}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-subtle hover:text-text-primary focus-visible:outline-2 focus-visible:outline-primary-600"
        >
          {visible ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      }
      {...props}
    />
  );
}
