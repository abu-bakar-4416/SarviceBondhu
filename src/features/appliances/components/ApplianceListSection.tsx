import {
  AlertTriangle,
  Calendar,
  Eye,
  Phone,
  Plus,
  RotateCcw,
  ShieldCheck,
  Tv,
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
import type { CustomerRecord } from '../../customers';
import type { ApplianceRecord } from '../types/appliance.types';
import {
  getApplianceWarrantyStatus,
  isWarrantyExpiringSoon,
  resolveCustomerForAppliance,
} from '../utils/applianceHelpers';
import {
  formatApplianceLocaleDate,
  getApplianceCustomerStatusLabel,
  getApplianceTypeLabel,
  getApplianceWarrantyLabel,
  getLocalizedAttentionReason,
} from '../utils/applianceL10n';

export interface ApplianceListSectionProps {
  appliances: ApplianceRecord[];
  totalAppliancesCount: number;
  customerMap: Map<string, CustomerRecord>;
  isLoading?: boolean;
  canManageAppliances?: boolean;
  onSelectAppliance: (appliance: ApplianceRecord) => void;
  onClearFilters: () => void;
  onAddApplianceClick: () => void;
}

function ApplianceListSkeleton({ ariaLabel }: { ariaLabel: string }) {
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

export function ApplianceListSection({
  appliances,
  totalAppliancesCount,
  customerMap,
  isLoading = false,
  canManageAppliances = true,
  onSelectAppliance,
  onClearFilters,
  onAddApplianceClick,
}: ApplianceListSectionProps) {
  const { locale, t, formatPhone } = useI18n();

  if (isLoading) {
    return (
      <ApplianceListSkeleton
        ariaLabel={t('appliancesModule.list.loadingAria')}
      />
    );
  }

  const isRegistryEmpty = totalAppliancesCount === 0;
  const isNoMatches = totalAppliancesCount > 0 && appliances.length === 0;

  return (
    <>
      {/* Desktop & Tablet Table */}
      <div className="hidden md:block">
        <Table aria-label={t('appliancesModule.list.tableAria')}>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{t('appliancesModule.list.columns.applianceId')}</TableHead>
              <TableHead>{t('appliancesModule.list.columns.customer')}</TableHead>
              <TableHead>{t('appliancesModule.list.columns.type')}</TableHead>
              <TableHead>{t('appliancesModule.list.columns.brandAndModel')}</TableHead>
              <TableHead>{t('appliancesModule.list.columns.serialNumber')}</TableHead>
              <TableHead>{t('appliancesModule.list.columns.installOrPurchase')}</TableHead>
              <TableHead>{t('appliancesModule.list.columns.warrantyStatus')}</TableHead>
              <TableHead>{t('appliancesModule.list.columns.lastService')}</TableHead>
              <TableHead className="text-right">
                {t('appliancesModule.list.columns.actions')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isRegistryEmpty ? (
              <TableEmpty
                colSpan={9}
                title={t('appliancesModule.list.emptyTitle')}
                description={t('appliancesModule.list.emptyDescription')}
                action={
                  canManageAppliances ? (
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                      onClick={onAddApplianceClick}
                    >
                      {t('appliancesModule.header.addButton')}
                    </Button>
                  ) : undefined
                }
              />
            ) : isNoMatches ? (
              <TableEmpty
                colSpan={9}
                title={t('appliancesModule.list.noMatchesTitle')}
                description={t('appliancesModule.list.noMatchesDescription')}
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    }
                    onClick={onClearFilters}
                  >
                    {t('appliancesModule.filters.clearFilters')}
                  </Button>
                }
              />
            ) : (
              appliances.map((appliance) => {
                const customer = resolveCustomerForAppliance(
                  appliance,
                  customerMap
                );
                const warrantyStatus = getApplianceWarrantyStatus(appliance);
                const expiringSoon = isWarrantyExpiringSoon(appliance);
                const attentionReason = getLocalizedAttentionReason(
                  appliance,
                  t,
                  locale
                );

                return (
                  <TableRow
                    key={appliance.id}
                    onClick={() => onSelectAppliance(appliance)}
                    className={cn(
                      'cursor-pointer',
                      customer?.status === 'Archived' && 'opacity-75'
                    )}
                  >
                    <TableCell className="whitespace-nowrap">
                      <div className="space-y-1">
                        <span className="font-semibold text-text-primary tabular-nums">
                          {appliance.applianceCode}
                        </span>
                        {attentionReason && (
                          <div className="flex items-center gap-1 text-[11px] font-medium text-warning-text">
                            <AlertTriangle
                              className="h-3 w-3 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{t('appliancesModule.list.attentionBadge')}</span>
                          </div>
                        )}
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="min-w-[165px] max-w-[220px]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-text-primary">
                            {customer
                              ? customer.name
                              : t('appliancesModule.list.unknownCustomer')}
                          </span>
                          {customer?.status === 'Archived' && (
                            <Badge variant="neutral" pill={false}>
                              {getApplianceCustomerStatusLabel(
                                customer.status,
                                t
                              )}
                            </Badge>
                          )}
                        </div>
                        {customer && (
                          <a
                            href={toBdTelHref(customer.phone)}
                            onClick={(event) => event.stopPropagation()}
                            className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:underline tabular-nums"
                          >
                            <Phone className="h-3 w-3 shrink-0" aria-hidden="true" />
                            {formatPhone(customer.phone)}
                          </a>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="whitespace-nowrap">
                      <Badge variant="neutral" pill={false}>
                        {getApplianceTypeLabel(appliance.applianceType, t)}
                      </Badge>
                    </TableCell>

                    <TableCell>
                      <div className="min-w-[160px] max-w-[220px]">
                        <p className="font-semibold text-text-primary">
                          {appliance.brand}
                        </p>
                        <p className="truncate text-xs text-text-muted">
                          {appliance.model}
                        </p>
                      </div>
                    </TableCell>

                    <TableCell className="whitespace-nowrap text-xs tabular-nums">
                      {appliance.serialNumber ?? '—'}
                    </TableCell>

                    <TableCell className="whitespace-nowrap">
                      <div className="space-y-0.5 text-xs">
                        <p className="font-medium text-text-primary tabular-nums">
                          {formatApplianceLocaleDate(
                            appliance.installationDate,
                            t,
                            locale
                          )}
                        </p>
                        <p className="text-[11px] text-text-muted tabular-nums">
                          {t('appliancesModule.list.boughtPrefix')}{' '}
                          {formatApplianceLocaleDate(
                            appliance.purchaseDate,
                            t,
                            locale
                          )}
                        </p>
                      </div>
                    </TableCell>

                    <TableCell className="whitespace-nowrap">
                      <div className="space-y-1">
                        <Badge
                          variant={
                            warrantyStatus === 'Under Warranty'
                              ? 'success'
                              : 'neutral'
                          }
                          dot
                        >
                          {getApplianceWarrantyLabel(warrantyStatus, t)}
                        </Badge>
                        {expiringSoon && (
                          <p className="text-[11px] font-medium text-warning-text tabular-nums">
                            {t('appliancesModule.list.expiryPrefix')}{' '}
                            {formatApplianceLocaleDate(
                              appliance.warrantyExpiryDate,
                              t,
                              locale
                            )}
                          </p>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="whitespace-nowrap text-xs text-text-secondary tabular-nums">
                      {appliance.lastServiceDate
                        ? formatApplianceLocaleDate(
                            appliance.lastServiceDate,
                            t,
                            locale
                          )
                        : t('appliancesModule.list.notServicedYet')}
                    </TableCell>

                    <TableCell className="text-right whitespace-nowrap">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={t('appliancesModule.list.detailsAria', {
                          code: appliance.applianceCode,
                        })}
                        leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={(event) => {
                          event.stopPropagation();
                          onSelectAppliance(appliance);
                        }}
                      >
                        {t('appliancesModule.list.detailsButton')}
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
        {isRegistryEmpty ? (
          <Card className="px-5 py-10 text-center">
            <Tv className="mx-auto h-8 w-8 text-text-muted" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-text-primary">
              {t('appliancesModule.list.emptyTitle')}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {t('appliancesModule.list.emptyDescription')}
            </p>
            {canManageAppliances && (
              <div className="mt-4">
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                  onClick={onAddApplianceClick}
                >
                  {t('appliancesModule.header.addButton')}
                </Button>
              </div>
            )}
          </Card>
        ) : isNoMatches ? (
          <Card className="px-5 py-10 text-center">
            <p className="text-sm font-semibold text-text-primary">
              {t('appliancesModule.list.noMatchesTitle')}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {t('appliancesModule.list.noMatchesDescription')}
            </p>
            <div className="mt-4">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={onClearFilters}
              >
                {t('appliancesModule.filters.clearFilters')}
              </Button>
            </div>
          </Card>
        ) : (
          appliances.map((appliance) => {
            const customer = resolveCustomerForAppliance(
              appliance,
              customerMap
            );
            const warrantyStatus = getApplianceWarrantyStatus(appliance);
            const attentionReason = getLocalizedAttentionReason(
              appliance,
              t,
              locale
            );

            return (
              <Card
                key={appliance.id}
                className={cn(
                  'space-y-3 p-4',
                  customer?.status === 'Archived' && 'opacity-80'
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-text-muted tabular-nums">
                        {appliance.applianceCode}
                      </span>
                      <Badge variant="neutral" pill={false}>
                        {getApplianceTypeLabel(appliance.applianceType, t)}
                      </Badge>
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-text-primary">
                      {appliance.brand} · {appliance.model}
                    </h3>
                  </div>

                  <Badge
                    variant={
                      warrantyStatus === 'Under Warranty' ? 'success' : 'neutral'
                    }
                    dot
                  >
                    {getApplianceWarrantyLabel(warrantyStatus, t)}
                  </Badge>
                </div>

                {attentionReason && (
                  <div className="flex items-center gap-1.5 rounded-lg border border-warning-border bg-warning-bg px-2.5 py-1.5 text-xs font-medium text-warning-text">
                    <AlertTriangle
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">{attentionReason}</span>
                  </div>
                )}

                <div className="space-y-1 text-xs">
                  <p className="font-medium text-text-primary">
                    {customer
                      ? customer.name
                      : t('appliancesModule.list.unknownCustomer')}
                  </p>
                  {customer && (
                    <div>
                      <a
                        href={toBdTelHref(customer.phone)}
                        className="inline-flex items-center gap-1.5 font-medium text-primary-600 tabular-nums"
                      >
                        <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {formatPhone(customer.phone)}
                      </a>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-lg border border-border-default bg-canvas px-3 py-2 text-xs">
                  <div>
                    <p className="text-[11px] text-text-muted">
                      {t('appliancesModule.list.columns.serialNumber')}
                    </p>
                    <p className="mt-0.5 truncate font-semibold text-text-primary tabular-nums">
                      {appliance.serialNumber ?? '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-text-muted">
                      {t('appliancesModule.list.columns.lastService')}
                    </p>
                    <p className="mt-0.5 inline-flex items-center gap-1 font-semibold text-text-primary tabular-nums">
                      <Calendar
                        className="h-3 w-3 shrink-0 text-text-muted"
                        aria-hidden="true"
                      />
                      {appliance.lastServiceDate
                        ? formatApplianceLocaleDate(
                            appliance.lastServiceDate,
                            t,
                            locale
                          )
                        : t('appliancesModule.list.none')}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-text-muted">
                      {t('appliancesModule.list.installedLabel')}
                    </p>
                    <p className="mt-0.5 font-medium text-text-secondary tabular-nums">
                      {formatApplianceLocaleDate(
                        appliance.installationDate,
                        t,
                        locale
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-text-muted">
                      {t('appliancesModule.list.warrantyExpLabel')}
                    </p>
                    <p className="mt-0.5 inline-flex items-center gap-1 font-medium text-text-secondary tabular-nums">
                      <ShieldCheck
                        className="h-3 w-3 shrink-0 text-text-muted"
                        aria-hidden="true"
                      />
                      {formatApplianceLocaleDate(
                        appliance.warrantyExpiryDate,
                        t,
                        locale
                      )}
                    </p>
                  </div>
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  fullWidth
                  leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => onSelectAppliance(appliance)}
                >
                  {t('appliancesModule.list.viewDetailsButton')}
                </Button>
              </Card>
            );
          })
        )}
      </div>
    </>
  );
}
