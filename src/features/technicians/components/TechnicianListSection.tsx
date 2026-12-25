import {
  Eye,
  Lock,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { cn } from '../../../utils/cn';
import { toBdTelHref } from '../../../utils/formatters';
import type { ServiceJobRecord } from '../../service-jobs';
import {
  TECHNICIAN_ACCOUNT_BADGE,
  TECHNICIAN_AVAILABILITY_BADGE,
  type TechnicianRecord,
} from '../types/technician.types';
import { getTechnicianJobSummary } from '../utils/technicianHelpers';
import {
  getTechnicianAccountStatusLabel,
  getTechnicianAvailabilityStatusLabel,
  getTechnicianPaymentLabel,
  getTechnicianSpecializationLabel,
  getTechnicianWorkingAreaLabel,
} from '../utils/technicianL10n';

export interface TechnicianListSectionProps {
  technicians: TechnicianRecord[];
  totalTechniciansCount: number;
  serviceJobs: ServiceJobRecord[];
  isLoading?: boolean;
  canManageStaff?: boolean;
  isLiveMode?: boolean;
  onSelectTechnician: (technician: TechnicianRecord) => void;
  onClearFilters: () => void;
  onAddTechnicianClick: () => void;
}

function TechnicianListSkeleton({ ariaLabel }: { ariaLabel: string }) {
  return (
    <Card
      className="space-y-3 p-5"
      aria-busy="true"
      aria-label={ariaLabel}
    >
      {[1, 2, 3, 4].map((row) => (
        <div
          key={row}
          className="h-12 w-full animate-pulse rounded-lg bg-subtle"
        />
      ))}
    </Card>
  );
}

export function TechnicianListSection({
  technicians,
  totalTechniciansCount,
  serviceJobs,
  isLoading = false,
  canManageStaff = true,
  isLiveMode = false,
  onSelectTechnician,
  onClearFilters,
  onAddTechnicianClick,
}: TechnicianListSectionProps) {
  const { t, formatNumber, formatPhone } = useI18n();

  if (isLoading) {
    return (
      <TechnicianListSkeleton
        ariaLabel={t('techniciansModule.list.loadingAria')}
      />
    );
  }

  const isRosterEmpty = totalTechniciansCount === 0;
  const isNoMatches = totalTechniciansCount > 0 && technicians.length === 0;

  return (
    <>
      {/* Desktop & Tablet Table */}
      <div className="hidden md:block">
        <Table aria-label={t('techniciansModule.list.tableAria')}>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{t('techniciansModule.list.columns.technician')}</TableHead>
              <TableHead>{t('techniciansModule.list.columns.phoneNumber')}</TableHead>
              <TableHead>{t('techniciansModule.list.columns.specialization')}</TableHead>
              <TableHead>{t('techniciansModule.list.columns.availability')}</TableHead>
              <TableHead className="text-center">
                {t('techniciansModule.list.columns.activeJobs')}
              </TableHead>
              <TableHead className="text-center">
                {t('techniciansModule.list.columns.completed')}
              </TableHead>
              <TableHead>{t('techniciansModule.list.columns.currentArea')}</TableHead>
              <TableHead>{t('techniciansModule.list.columns.payment')}</TableHead>
              <TableHead className="text-right">
                {t('techniciansModule.list.columns.actions')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isRosterEmpty ? (
              <TableEmpty
                colSpan={9}
                title={t('techniciansModule.list.emptyTitle')}
                description={t('techniciansModule.list.emptyDescription')}
                action={
                  canManageStaff ? (
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                      onClick={onAddTechnicianClick}
                    >
                      {isLiveMode
                        ? t('techniciansModule.live.inviteButton')
                        : t('techniciansModule.header.addButton')}
                    </Button>
                  ) : undefined
                }
              />
            ) : isNoMatches ? (
              <TableEmpty
                colSpan={9}
                title={t('techniciansModule.list.noMatchesTitle')}
                description={t('techniciansModule.list.noMatchesDescription')}
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    }
                    onClick={onClearFilters}
                  >
                    {t('techniciansModule.filters.clearFilters')}
                  </Button>
                }
              />
            ) : (
              technicians.map((tech) => {
                const summary = getTechnicianJobSummary(tech, serviceJobs);
                const isSuspended = tech.accountStatus === 'Suspended';

                return (
                  <TableRow
                    key={tech.id}
                    onClick={() => onSelectTechnician(tech)}
                    className={cn(
                      'cursor-pointer',
                      isSuspended && 'opacity-75'
                    )}
                  >
                    <TableCell>
                      <div className="min-w-[165px]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-text-primary">
                            {tech.name}
                          </span>
                          {isSuspended && (
                            <Badge variant={TECHNICIAN_ACCOUNT_BADGE.Suspended} dot>
                              {getTechnicianAccountStatusLabel('Suspended', t)}
                            </Badge>
                          )}
                        </div>
                        <span className="mt-0.5 block text-xs text-text-muted tabular-nums">
                          {tech.technicianCode} · {tech.id}
                        </span>
                      </div>
                    </TableCell>

                    <TableCell className="whitespace-nowrap">
                      <a
                        href={toBdTelHref(tech.phone)}
                        onClick={(event) => event.stopPropagation()}
                        className="inline-flex items-center gap-1.5 font-medium text-primary-600 hover:underline tabular-nums"
                      >
                        <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {formatPhone(tech.phone)}
                      </a>
                    </TableCell>

                    <TableCell>
                      <div className="flex flex-wrap gap-1 min-w-[150px]">
                        {tech.specializations.map((spec) => (
                          <Badge key={spec} variant="neutral" pill={false}>
                            {getTechnicianSpecializationLabel(spec, t)}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>

                    <TableCell className="whitespace-nowrap">
                      <Badge
                        variant={TECHNICIAN_AVAILABILITY_BADGE[tech.availability]}
                        dot
                      >
                        {getTechnicianAvailabilityStatusLabel(
                          tech.availability,
                          t
                        )}
                      </Badge>
                    </TableCell>

                    <TableCell className="text-center whitespace-nowrap">
                      <div className="space-y-0.5">
                        <span className="font-semibold text-text-primary tabular-nums">
                          {formatNumber(summary.activeJobs.length)}
                        </span>
                        {summary.activeJobs.length > 0 && (
                          <p className="text-[11px] text-text-muted tabular-nums">
                            {t('techniciansModule.list.primaryShortCount', {
                              primary: formatNumber(summary.primaryActiveCount),
                              supporting: formatNumber(
                                summary.supportingActiveCount
                              ),
                            })}
                          </p>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="text-center whitespace-nowrap font-semibold text-text-primary tabular-nums">
                      {formatNumber(summary.completedJobs.length)}
                    </TableCell>

                    <TableCell className="whitespace-nowrap text-xs text-text-secondary">
                      {getTechnicianWorkingAreaLabel(tech.currentArea, t)}
                    </TableCell>

                    <TableCell className="whitespace-nowrap">
                      <Badge
                        variant={tech.canCollectPayment ? 'success' : 'neutral'}
                      >
                        {tech.canCollectPayment ? (
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <Lock className="h-3 w-3" aria-hidden="true" />
                        )}
                        {getTechnicianPaymentLabel(tech.canCollectPayment, t)}
                      </Badge>
                    </TableCell>

                    <TableCell className="text-right whitespace-nowrap">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={t('techniciansModule.list.detailsAria', {
                          name: tech.name,
                        })}
                        leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={(event) => {
                          event.stopPropagation();
                          onSelectTechnician(tech);
                        }}
                      >
                        {t('techniciansModule.list.detailsButton')}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Mobile Compact Cards (< 768px) */}
      <div className="space-y-3 md:hidden">
        {isRosterEmpty ? (
          <Card className="px-5 py-10 text-center">
            <Users className="mx-auto h-8 w-8 text-text-muted" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-text-primary">
              {t('techniciansModule.list.emptyTitle')}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {t('techniciansModule.list.mobileEmptyDescription')}
            </p>
            {canManageStaff && (
              <div className="mt-4">
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                  onClick={onAddTechnicianClick}
                >
                  {isLiveMode
                    ? t('techniciansModule.live.inviteButton')
                    : t('techniciansModule.header.addButton')}
                </Button>
              </div>
            )}
          </Card>
        ) : isNoMatches ? (
          <Card className="px-5 py-10 text-center">
            <p className="text-sm font-semibold text-text-primary">
              {t('techniciansModule.list.noMatchesTitle')}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {t('techniciansModule.list.mobileNoMatchesDescription')}
            </p>
            <div className="mt-4">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={onClearFilters}
              >
                {t('techniciansModule.filters.clearFilters')}
              </Button>
            </div>
          </Card>
        ) : (
          technicians.map((tech) => {
            const summary = getTechnicianJobSummary(tech, serviceJobs);
            const isSuspended = tech.accountStatus === 'Suspended';

            return (
              <Card
                key={tech.id}
                className={cn('space-y-3 p-4', isSuspended && 'opacity-80')}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-sm font-semibold text-text-primary">
                        {tech.name}
                      </h3>
                      {isSuspended && (
                        <Badge variant="danger" dot>
                          {getTechnicianAccountStatusLabel('Suspended', t)}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-text-muted tabular-nums">
                      {tech.technicianCode} · {tech.id}
                    </p>
                  </div>

                  <Badge
                    variant={TECHNICIAN_AVAILABILITY_BADGE[tech.availability]}
                    dot
                  >
                    {getTechnicianAvailabilityStatusLabel(tech.availability, t)}
                  </Badge>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div>
                    <a
                      href={toBdTelHref(tech.phone)}
                      className="inline-flex items-center gap-1.5 font-medium text-primary-600 tabular-nums"
                    >
                      <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {formatPhone(tech.phone)}
                    </a>
                  </div>
                  <p className="flex items-center gap-1.5 text-text-secondary">
                    <MapPin
                      className="h-3.5 w-3.5 shrink-0 text-text-muted"
                      aria-hidden="true"
                    />
                    <span>
                      {t('techniciansModule.list.areaPrefix')}{' '}
                      {getTechnicianWorkingAreaLabel(tech.currentArea, t)}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {tech.specializations.map((spec) => (
                    <Badge key={spec} variant="neutral" pill={false}>
                      {getTechnicianSpecializationLabel(spec, t)}
                    </Badge>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-lg border border-border-default bg-canvas px-3 py-2 text-center">
                  <div>
                    <p className="text-[11px] text-text-muted">
                      {t('techniciansModule.list.mobileActiveJobs')}
                    </p>
                    <p className="text-xs font-semibold text-text-primary tabular-nums">
                      {formatNumber(summary.activeJobs.length)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-text-muted">
                      {t('techniciansModule.list.mobileCompleted')}
                    </p>
                    <p className="text-xs font-semibold text-text-primary tabular-nums">
                      {formatNumber(summary.completedJobs.length)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-text-muted">
                      {t('techniciansModule.list.mobilePayment')}
                    </p>
                    <p
                      className={cn(
                        'text-xs font-semibold',
                        tech.canCollectPayment
                          ? 'text-success-text'
                          : 'text-text-secondary'
                      )}
                    >
                      {getTechnicianPaymentLabel(tech.canCollectPayment, t)}
                    </p>
                  </div>
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  fullWidth
                  leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => onSelectTechnician(tech)}
                >
                  {t('techniciansModule.list.viewDetailsMobileButton')}
                </Button>
              </Card>
            );
          })
        )}
      </div>
    </>
  );
}
