import type {
  HTMLAttributes,
  ReactNode,
  TableHTMLAttributes,
  TdHTMLAttributes,
  ThHTMLAttributes,
} from 'react';
import { cn } from '../../utils/cn';

export function Table({
  className,
  children,
  ...props
}: TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="w-full overflow-x-auto overscroll-x-contain rounded-2xl border border-border-default bg-surface shadow-card">
      <table
        className={cn(
          'w-full min-w-[640px] border-collapse text-left text-sm',
          className
        )}
        {...props}
      >
        {children}
      </table>
    </div>
  );
}

export function TableHeader({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <thead
      // NOTE: no sticky positioning here. The table wrapper uses
      // overflow-x-auto, which makes it a scroll container; a sticky thead
      // with a top offset (previously top-[72px] for the app topbar) is
      // pushed down inside that container and overlaps the first rows.
      className={cn('bg-subtle/80 border-b border-border-default', className)}
      {...props}
    >
      {children}
    </thead>
  );
}

export function TableBody({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <tbody className={cn('divide-y divide-subtle bg-surface', className)} {...props}>
      {children}
    </tbody>
  );
}

export function TableRow({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn('transition-colors duration-150 hover:bg-primary-50/55', className)}
      {...props}
    >
      {children}
    </tr>
  );
}

export function TableHead({
  className,
  children,
  ...props
}: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      scope="col"
      className={cn(
        'px-4 py-3 text-xs font-semibold uppercase tracking-wider text-text-secondary whitespace-nowrap align-middle leading-5',
        className
      )}
      {...props}
    >
      {children}
    </th>
  );
}

export function TableCell({
  className,
  children,
  ...props
}: TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={cn(
        'px-4 py-3 text-[13px] sm:text-sm font-medium text-text-secondary align-middle leading-5 [overflow-wrap:anywhere]',
        className
      )}
      {...props}
    >
      {children}
    </td>
  );
}

export interface TableEmptyProps {
  colSpan: number;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function TableEmpty({
  colSpan,
  title,
  description,
  action,
}: TableEmptyProps) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-12 text-center">
        <div className="mx-auto flex max-w-sm flex-col items-center gap-2">
          <p className="text-sm font-semibold text-text-primary">{title}</p>
          {description && (
            <p className="text-xs leading-5 text-text-muted">{description}</p>
          )}
          {action && <div className="mt-2">{action}</div>}
        </div>
      </td>
    </tr>
  );
}
