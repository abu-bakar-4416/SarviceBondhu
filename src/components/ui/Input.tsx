import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../utils/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  leftAddon?: ReactNode;
  rightAddon?: ReactNode;
  containerClassName?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      helperText,
      error,
      leftAddon,
      rightAddon,
      containerClassName,
      className,
      id,
      required,
      disabled,
      ...props
    },
    ref
  ) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const errorId = `${inputId}-error`;
    const helperId = `${inputId}-helper`;

    const describedBy = error
      ? errorId
      : helperText
        ? helperId
        : undefined;

    return (
      <div className={cn('w-full', containerClassName)}>
        {label && (
          <label
            htmlFor={inputId}
            className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
          >
            {label}
            {required && (
              <span className="ml-0.5 text-danger-600" aria-hidden="true">
                *
              </span>
            )}
          </label>
        )}

        <div
          className={cn(
            'flex h-10 w-full items-center overflow-hidden rounded-lg border bg-surface transition-all duration-150',
            error
              ? 'border-danger-600 focus-within:border-danger-600 focus-within:ring-3 focus-within:ring-danger-600/15'
              : 'border-border-strong focus-within:border-primary-600 focus-within:ring-3 focus-within:ring-primary-600/15',
            disabled && 'bg-subtle opacity-75 cursor-not-allowed'
          )}
        >
          {leftAddon && (
            <span className="flex h-full items-center border-r border-border-default bg-canvas px-3 text-xs font-medium text-text-secondary select-none">
              {leftAddon}
            </span>
          )}

          <input
            ref={ref}
            id={inputId}
            required={required}
            disabled={disabled}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy}
            className={cn(
              'h-full w-full bg-transparent px-3 text-sm text-text-primary placeholder:text-text-muted',
              'focus:outline-none disabled:cursor-not-allowed',
              className
            )}
            {...props}
          />

          {rightAddon && (
            <span className="flex h-full items-center pr-3 text-text-muted">
              {rightAddon}
            </span>
          )}
        </div>

        {error ? (
          <p id={errorId} className="mt-1.5 text-xs font-medium text-danger-text">
            {error}
          </p>
        ) : (
          helperText && (
            <p id={helperId} className="mt-1.5 text-xs text-text-muted">
              {helperText}
            </p>
          )
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';
