import { useEffect, useId, useRef, useState, type HTMLAttributes, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { cn } from '../../utils/cn';

export type ModalVariant = 'dialog' | 'drawer';
export type ModalSize = 'sm' | 'md' | 'lg';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  variant?: ModalVariant;
  size?: ModalSize;
  children: ReactNode;
  footer?: ReactNode;
  closeOnBackdrop?: boolean;
}

const dialogSizeClasses: Record<ModalSize, string> = {
  sm: 'max-w-[440px]',
  md: 'max-w-[540px]',
  lg: 'max-w-[640px]',
};

const modalStack: string[] = [];
let bodyOverflowBeforeFirstModal: string | null = null;

const drawerSizeClasses: Record<ModalSize, string> = {
  sm: 'max-w-sm',
  md: 'max-w-[480px]',
  lg: 'max-w-xl',
};

export function Modal({
  open,
  onClose,
  title,
  description,
  variant = 'dialog',
  size = 'md',
  children,
  footer,
  closeOnBackdrop = true,
}: ModalProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [stackDepth, setStackDepth] = useState(0);

  useEffect(() => {
    if (!open) return;

    const modalId = titleId;
    modalStack.push(modalId);
    setStackDepth(modalStack.length);
    const isTopModal = () => modalStack[modalStack.length - 1] === modalId;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const focusableSelector =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    const focusTimer = window.setTimeout(() => {
      if (!isTopModal()) return;
      const firstField = panel?.querySelector<HTMLElement>(
        'input:not([disabled]), select:not([disabled]), textarea:not([disabled])'
      );
      const firstFocusable = panel?.querySelector<HTMLElement>(focusableSelector);
      (firstField ?? firstFocusable ?? panel)?.focus();
    }, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isTopModal()) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab' || !panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(focusableSelector)
      ).filter((element) => element.offsetParent !== null || element === document.activeElement);
      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    if (modalStack.length === 1) {
      bodyOverflowBeforeFirstModal = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      const stackIndex = modalStack.indexOf(modalId);
      if (stackIndex >= 0) modalStack.splice(stackIndex, 1);
      if (modalStack.length === 0) {
        document.body.style.overflow = bodyOverflowBeforeFirstModal ?? '';
        bodyOverflowBeforeFirstModal = null;
      }
      window.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused?.isConnected) {
        previouslyFocused.focus?.();
      }
    };
    // onClose is intentionally read through a ref: inline callbacks from callers
    // must not rerun this effect and steal focus while the user is typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, titleId]);
  if (!open) return null;

  const isDrawer = variant === 'drawer';

  return (
    <div
      style={{ zIndex: 50 + Math.max(0, stackDepth - 1) * 10 }}
      className={cn(
        'fixed inset-0 flex',
        isDrawer ? 'justify-end' : 'items-end justify-center p-3 sm:items-center sm:p-4'
      )}
    >
      <div
        className="animate-sb-fade-in fixed inset-0 bg-primary-950/55 backdrop-blur-[2px] transition-opacity duration-150"
        onClick={closeOnBackdrop ? onClose : undefined}
        aria-hidden="true"
      />

      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className={cn(
          'relative z-10 flex w-full flex-col bg-surface shadow-modal border border-border-default outline-none',
          isDrawer
            ? cn('animate-sb-drawer-in h-full max-h-dvh border-r-0 border-y-0', drawerSizeClasses[size])
            : cn('animate-sb-dialog-in max-h-[92dvh] rounded-3xl sm:max-h-[90dvh]', dialogSizeClasses[size])
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border-default px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-[15px] font-semibold leading-[22px] text-text-primary"
            >
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="mt-1 text-xs leading-5 text-text-muted">
                {description}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-text-muted transition-colors duration-150 hover:bg-subtle hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6">{children}</div>

        {footer && (
          <div className="flex flex-col-reverse gap-3 border-t sm:flex-row sm:flex-wrap sm:items-center sm:justify-end border-border-default bg-canvas/60 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function ModalBody({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('space-y-4', className)} {...props}>
      {children}
    </div>
  );
}
