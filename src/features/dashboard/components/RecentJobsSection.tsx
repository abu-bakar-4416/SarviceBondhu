import { ArrowRight, MapPin, Phone, UserCheck } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
  type BadgeVariant,
} from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { toBdTelHref } from '../../../utils/formatters';
import type {
  DashboardPaymentStatus,
  JobStatus,
  RecentServiceJob,
} from '../types/dashboard.types';
import {
  getApplianceCategoryLabel,
  getJobStatusLabel,
  getPaymentStatusLabel,
  localizeScheduleOrDueLabel,
} from '../utils/dashboardL10n';

export interface RecentJobsSectionProps {
  jobs: RecentServiceJob[];
  onViewAllJobs: () => void;
  hideFinancials?: boolean;
}

const jobStatusVariant: Record<JobStatus, BadgeVariant> = {
  Pending: 'warning',
  Assigned: 'info',
  'In Progress': 'primary',
  'On Hold': 'neutral',
  Completed: 'success',
  Cancelled: 'danger',
};

const paymentStatusVariant: Record<DashboardPaymentStatus, BadgeVariant> = {
  Paid: 'success',
  Partial: 'warning',
  Unpaid: 'danger',
  Unbilled: 'neutral',
  'Advance Collected': 'info',
  'No Charge': 'neutral',
};

export function RecentJobsSection({
  jobs,
  onViewAllJobs,
  hideFinancials = false,
}: RecentJobsSectionProps) {
  const { locale, t, formatCurrency, formatPhone } = useI18n();

  return (
    <Card padded={false} className="overflow-hidden">
      <CardHeader className="flex-row items-center justify-between gap-4">
        <div className="min-w-0">
          <CardTitle>{t('dashboard.recentJobs.title')}</CardTitle>
          <CardDescription>
            {t('dashboard.recentJobs.subtitle')}
          </CardDescription>
        </div>

        <Button
          variant="secondary"
          size="sm"
          rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={onViewAllJobs}
          className="shrink-0"
        >
          {t('dashboard.recentJobs.viewAll')}
        </Button>
      </CardHeader>

      {/* Desktop & Tablet Table */}
      <div className="hidden md:block">
        <Table className="rounded-none border-0 shadow-none">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{t('dashboard.recentJobs.columns.jobId')}</TableHead>
              <TableHead>{t('dashboard.recentJobs.columns.customer')}</TableHead>
              <TableHead>
                {t('dashboard.recentJobs.columns.applianceAndIssue')}
              </TableHead>
              <TableHead>
                {t('dashboard.recentJobs.columns.technician')}
              </TableHead>
              <TableHead>{t('dashboard.recentJobs.columns.status')}</TableHead>
              {!hideFinancials && (
                <TableHead className="text-right">
                  {t('dashboard.recentJobs.columns.bill')}
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {jobs.length === 0 ? (
              <TableEmpty
                colSpan={hideFinancials ? 5 : 6}
                title={t('dashboard.recentJobs.emptyTitle')}
                description={t('dashboard.recentJobs.emptyDescription')}
              />
            ) : (
              jobs.map((job) => (
                <TableRow key={job.id}>
                  <TableCell className="whitespace-nowrap align-top">
                    <div className="flex flex-col gap-1">
                      <span className="font-semibold text-text-primary tabular-nums">
                        {job.jobNumber}
                      </span>
                      <span className="text-xs text-text-muted">
                        {localizeScheduleOrDueLabel(job.scheduledLabel, t, locale)}
                      </span>
                      {job.priority === 'Urgent' && (
                        <span>
                          <Badge variant="danger" pill={false}>
                            {t('dashboard.recentJobs.urgent')}
                          </Badge>
                        </span>
                      )}
                    </div>
                  </TableCell>

                  <TableCell className="align-top">
                    <div className="min-w-[160px]">
                      <p className="font-medium text-text-primary">
                        {job.customerName}
                      </p>
                      <a
                        href={toBdTelHref(job.customerPhone)}
                        className="mt-0.5 inline-flex items-center gap-1 text-xs text-primary-600 hover:underline tabular-nums"
                      >
                        <Phone className="h-3 w-3" aria-hidden="true" />
                        {formatPhone(job.customerPhone)}
                      </a>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-text-muted">
                        <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                        {job.area}
                      </p>
                    </div>
                  </TableCell>

                  <TableCell className="align-top">
                    <div className="min-w-[190px] max-w-[260px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="neutral" pill={false}>
                          {getApplianceCategoryLabel(job.applianceCategory, t)}
                        </Badge>
                        <span className="truncate text-xs font-medium text-text-primary">
                          {job.applianceModel}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-4 text-text-muted">
                        {job.issueSummary}
                      </p>
                    </div>
                  </TableCell>

                  <TableCell className="whitespace-nowrap align-top">
                    {job.technicianName ? (
                      <span className="inline-flex items-center gap-1.5 text-[13px] text-text-primary">
                        <UserCheck
                          className="h-3.5 w-3.5 text-text-muted"
                          aria-hidden="true"
                        />
                        {job.technicianName}
                      </span>
                    ) : (
                      <span className="text-xs italic text-text-muted">
                        {t('dashboard.recentJobs.unassigned')}
                      </span>
                    )}
                  </TableCell>

                  <TableCell className="whitespace-nowrap align-top">
                    <Badge variant={jobStatusVariant[job.status]} dot>
                      {getJobStatusLabel(job.status, t)}
                    </Badge>
                  </TableCell>

                  {!hideFinancials && (
                    <TableCell className="whitespace-nowrap text-right align-top">
                      {job.totalAmount !== null && job.paymentStatus !== null ? (
                        <div className="flex flex-col items-end gap-1">
                          <span className="font-semibold text-text-primary tabular-nums">
                            {formatCurrency(job.totalAmount)}
                          </span>
                          <Badge variant={paymentStatusVariant[job.paymentStatus]}>
                            {getPaymentStatusLabel(job.paymentStatus, t)}
                          </Badge>
                        </div>
                      ) : null}
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Mobile Compact Stacked Cards (< 768px) */}
      <div className="divide-y divide-subtle md:hidden">
        {jobs.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <p className="text-sm font-medium text-text-primary">
              {t('dashboard.recentJobs.emptyTitle')}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {t('dashboard.recentJobs.emptyDescription')}
            </p>
          </div>
        ) : (
          jobs.map((job) => (
            <div key={job.id} className="space-y-2.5 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-text-primary tabular-nums">
                      {job.jobNumber}
                    </span>
                    {job.priority === 'Urgent' && (
                      <Badge variant="danger" pill={false}>
                        {t('dashboard.recentJobs.urgent')}
                      </Badge>
                    )}
                    <span className="text-xs text-text-muted">
                      · {localizeScheduleOrDueLabel(job.scheduledLabel, t, locale)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-text-primary">
                    {job.customerName}
                  </p>
                </div>

                <Badge variant={jobStatusVariant[job.status]} dot>
                  {getJobStatusLabel(job.status, t)}
                </Badge>
              </div>

              <div className="space-y-1 text-xs text-text-secondary">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="neutral" pill={false}>
                    {getApplianceCategoryLabel(job.applianceCategory, t)}
                  </Badge>
                  <span className="font-medium text-text-primary">
                    {job.applianceModel}
                  </span>
                </div>
                <p className="text-text-muted">{job.issueSummary}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={toBdTelHref(job.customerPhone)}
                    className="inline-flex items-center gap-1 font-medium text-primary-600 tabular-nums"
                  >
                    <Phone className="h-3 w-3" aria-hidden="true" />
                    {formatPhone(job.customerPhone)}
                  </a>
                  <span className="text-text-muted">
                    {job.technicianName ?? t('dashboard.recentJobs.unassigned')}
                  </span>
                </div>

                {!hideFinancials &&
                job.totalAmount !== null &&
                job.paymentStatus !== null ? (
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-text-primary tabular-nums">
                      {formatCurrency(job.totalAmount)}
                    </span>
                    <Badge variant={paymentStatusVariant[job.paymentStatus]}>
                      {getPaymentStatusLabel(job.paymentStatus, t)}
                    </Badge>
                  </div>
                ) : null}
              </div>
            </div>
          ))
        )}
      </div>
    </Card>
  );
}
