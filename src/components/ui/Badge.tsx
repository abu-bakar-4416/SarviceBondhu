import type { HTMLAttributes } from 'react';
import { cn } from '../../utils/cn';

export type BadgeVariant =
  | 'neutral'
  | 'primary'
  | 'success'
  | 'warning'
  | 'info'
  | 'danger';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  dot?: boolean;
  pill?: boolean;
}

const variantClasses: Record<BadgeVariant, string> = {
  neutral: 'bg-subtle text-text-secondary border-border-default',
  primary: 'bg-primary-50 text-primary-800 border-primary-600/20',
  success: 'bg-success-bg text-success-text border-success-border',
  warning: 'bg-warning-bg text-warning-text border-warning-border',
  info: 'bg-info-bg text-info-text border-info-border',
  danger: 'bg-danger-bg text-danger-text border-danger-border',
};

const dotClasses: Record<BadgeVariant, string> = {
  neutral: 'bg-text-muted',
  primary: 'bg-primary-600',
  success: 'bg-success-text',
  warning: 'bg-warning-text',
  info: 'bg-info-text',
  danger: 'bg-danger-text',
};

export function Badge({
  variant = 'neutral',
  dot = false,
  pill = true,
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 border px-2.5 py-0.5 text-xs font-medium leading-4 whitespace-nowrap',
        pill ? 'rounded-full' : 'rounded-md',
        variantClasses[variant],
        className
      )}
      {...props}
    >
      {dot && (
        <span
          className={cn('h-1.5 w-1.5 rounded-full shrink-0', dotClasses[variant])}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}
