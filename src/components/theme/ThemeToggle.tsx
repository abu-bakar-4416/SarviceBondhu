import { Moon, Sun } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { cn } from '../../utils/cn';
import { useTheme } from './ThemeContext';

export function ThemeToggle({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';
  const label = isDark ? t('common.lightMode') : t('common.darkMode');

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      aria-pressed={isDark}
      title={label}
      className={cn(
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border-default bg-surface px-3 text-sm font-semibold text-text-primary shadow-xs transition duration-200 hover:-translate-y-0.5 hover:border-primary-100 hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600',
        className
      )}
    >
      {isDark ? (
        <Sun className="h-5 w-5 text-amber-500" aria-hidden="true" />
      ) : (
        <Moon className="h-5 w-5 text-primary-700" aria-hidden="true" />
      )}
      <span className="hidden xl:inline">{label}</span>
    </button>
  );
}
