import { useMemo, useState } from 'react';
import { AlertCircle, Check, Lock, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { useI18n } from '../../../i18n';
import type { DbMemberRole } from '../../../types/database.types';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type BadgeVariant,
} from '../../../components/ui';
import { cn } from '../../../utils/cn';
import {
  DOCUMENTED_PERMISSIONS_MATRIX,
  DOCUMENTED_ROLES,
} from '../data/mockSettingsData';
import type {
  DocumentedRoleId,
  PermissionAccessLevel,
  PermissionMatrixRow,
} from '../types/settings.types';
import {
  getPermissionAccessLabel,
  getPermissionActionCategoryLabel,
  getPermissionCapabilityLabel,
  getPermissionModuleLabel,
  localizeDocumentedRole,
} from '../utils/settingsL10n';

type ActionCategoryFilter =
  | 'All'
  | PermissionMatrixRow['actionCategory'];

const levelBadgeVariant: Record<PermissionAccessLevel, BadgeVariant> = {
  Full: 'success',
  Approve: 'success',
  Create: 'info',
  Read: 'info',
  Update: 'info',
  Request: 'warning',
  Limited: 'warning',
  None: 'neutral',
};

const actionCategoryBadgeVariant: Record<
  PermissionMatrixRow['actionCategory'],
  BadgeVariant
> = {
  Read: 'info',
  Create: 'primary',
  Update: 'warning',
  'Delete / Archive': 'danger',
  Approve: 'success',
};

export interface RolesAndPermissionsSectionProps {
  isLiveMode?: boolean;
  memberRole?: DbMemberRole;
}

export function RolesAndPermissionsSection({
  isLiveMode = false,
  memberRole,
}: RolesAndPermissionsSectionProps) {
  const { formatNumber, t } = useI18n();
  const [focusedRoleId, setFocusedRoleId] =
    useState<DocumentedRoleId>('shop_owner');
  const [categoryFilter, setCategoryFilter] =
    useState<ActionCategoryFilter>('All');

  const liveRoleLabel =
    memberRole === 'owner'
      ? t('roles.owner')
      : memberRole === 'manager'
        ? t('roles.manager')
        : t('roles.technician');

  const focusedRole = useMemo(
    () =>
      DOCUMENTED_ROLES.find((r) => r.id === focusedRoleId) ??
      DOCUMENTED_ROLES[0],
    [focusedRoleId]
  );

  const focusedLocalized = useMemo(
    () => localizeDocumentedRole(focusedRole, t),
    [focusedRole, t]
  );

  const filteredRows = useMemo(
    () =>
      categoryFilter === 'All'
        ? DOCUMENTED_PERMISSIONS_MATRIX
        : DOCUMENTED_PERMISSIONS_MATRIX.filter(
            (row) => row.actionCategory === categoryFilter
          ),
    [categoryFilter]
  );

  const categories: ActionCategoryFilter[] = [
    'All',
    'Read',
    'Create',
    'Update',
    'Delete / Archive',
    'Approve',
  ];

  return (
    <div className="space-y-6">
      {/* Server-Side Security & Governance Notice */}
      {isLiveMode ? (
        <div
          role="note"
          className="flex items-start gap-3 rounded-xl border border-info-border bg-info-bg px-4 py-3 text-xs leading-5 text-info-text"
        >
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="font-medium">
            {t('settingsModule.live.rolesLiveBanner', {
              role: liveRoleLabel,
            })}
          </p>
        </div>
      ) : (
        <div
          role="note"
          className="flex items-start gap-3 rounded-xl border border-warning-border bg-warning-bg px-4 py-3 text-xs leading-5 text-warning-text"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              {t('settingsModule.rolesSection.demoNoticeTitle')}
            </p>
            <p className="mt-0.5">
              {t('settingsModule.rolesSection.demoNoticeBody')}
            </p>
          </div>
        </div>
      )}

      {/* Role Selector Cards */}
      <section aria-label={t('settingsModule.rolesSection.rolesSectionAria')}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {DOCUMENTED_ROLES.map((role) => {
            const isSelected = role.id === focusedRoleId;
            const localizedRole = localizeDocumentedRole(role, t);
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => setFocusedRoleId(role.id)}
                aria-pressed={isSelected}
                className="min-w-0 text-left rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
              >
                <Card
                  className={cn(
                    'h-full p-4 transition-all duration-150 hover:border-border-strong',
                    isSelected &&
                      'border-primary-600 bg-primary-50/35 ring-2 ring-primary-600/15'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <Badge
                      variant={role.badgeVariant}
                      className="max-w-full whitespace-normal text-left"
                    >
                      {localizedRole.name}
                    </Badge>
                    <Lock
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-text-muted"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-2 text-[11px] font-medium text-text-muted">
                    {localizedRole.scope}
                  </p>
                  <p className="mt-1 line-clamp-3 text-xs leading-4 text-text-secondary">
                    {localizedRole.summary}
                  </p>
                </Card>
              </button>
            );
          })}
        </div>
      </section>

      {/* Focused Role Details & Restrictions */}
      <Card padded={false}>
        <CardHeader className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>{focusedLocalized.name}</CardTitle>
              <Badge variant={focusedRole.badgeVariant}>
                {focusedLocalized.scope}
              </Badge>
            </div>
            <CardDescription className="mt-1">
              {focusedLocalized.summary}
            </CardDescription>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-lg border border-border-default bg-canvas px-3 py-1.5 text-xs font-medium text-text-secondary shrink-0 self-start sm:self-center">
            <ShieldCheck className="h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
            {t('settingsModule.rolesSection.protectedPolicyBadge')}
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
            {t('settingsModule.rolesSection.restrictionsHeading')}
          </p>
          <ul className="space-y-2">
            {focusedLocalized.restrictions.map((restriction) => (
              <li
                key={restriction}
                className="flex items-start gap-2 text-xs leading-5 text-text-secondary"
              >
                <AlertCircle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger-text"
                  aria-hidden="true"
                />
                <span>{restriction}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {/* Full Documented Permissions Matrix */}
      <Card padded={false} className="overflow-hidden">
        <CardHeader className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>
                {t('settingsModule.rolesSection.matrixTitle')}
              </CardTitle>
              <CardDescription>
                {t('settingsModule.rolesSection.matrixDescription')}
              </CardDescription>
            </div>
            <span className="text-xs text-text-muted tabular-nums">
              {filteredRows.length === 1
                ? t('settingsModule.rolesSection.capabilitiesShownSingle')
                : t('settingsModule.rolesSection.capabilitiesShownPlural', {
                    count: formatNumber(filteredRows.length),
                  })}
            </span>
          </div>

          <div
            role="tablist"
            aria-label={t('settingsModule.rolesSection.filterByActionAria')}
            className="flex flex-wrap gap-1.5"
          >
            {categories.map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategoryFilter(cat)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-xs font-medium transition-colors',
                    active
                      ? 'bg-primary-50 text-primary-800 border border-primary-600/20'
                      : 'bg-canvas text-text-secondary border border-transparent hover:bg-subtle'
                  )}
                >
                  {getPermissionActionCategoryLabel(cat, t)}
                </button>
              );
            })}
          </div>
        </CardHeader>

        {/* Desktop & Tablet Matrix Table */}
        <div className="hidden lg:block">
          <Table className="rounded-none border-0 shadow-none">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>
                  {t('settingsModule.rolesSection.tableModuleCapabilityHeader')}
                </TableHead>
                <TableHead>
                  {t('settingsModule.rolesSection.tableActionHeader')}
                </TableHead>
                {DOCUMENTED_ROLES.map((role) => (
                  <TableHead
                    key={role.id}
                    className={cn(
                      role.id === focusedRoleId && 'bg-primary-50/50 text-primary-800'
                    )}
                  >
                    {localizeDocumentedRole(role, t).name}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRows.map((row) => (
                <TableRow key={row.id} className="hover:bg-canvas/60">
                  <TableCell>
                    <div className="min-w-[210px]">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                        {getPermissionModuleLabel(row.module, t)}
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-text-primary">
                        {getPermissionCapabilityLabel(row, t)}
                      </p>
                    </div>
                  </TableCell>

                  <TableCell className="whitespace-nowrap">
                    <Badge
                      variant={actionCategoryBadgeVariant[row.actionCategory]}
                      pill={false}
                    >
                      {getPermissionActionCategoryLabel(row.actionCategory, t)}
                    </Badge>
                  </TableCell>

                  {DOCUMENTED_ROLES.map((role) => {
                    const cell = row.accessByRole[role.id];
                    return (
                      <TableCell
                        key={role.id}
                        className={cn(
                          'whitespace-nowrap',
                          role.id === focusedRoleId && 'bg-primary-50/25'
                        )}
                      >
                        <Badge variant={levelBadgeVariant[cell.level]}>
                          {cell.allowed ? (
                            <Check className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <X className="h-3 w-3" aria-hidden="true" />
                          )}
                          {getPermissionAccessLabel(cell.label, t)}
                        </Badge>
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {/* Mobile & Tablet Focused-Role Capability Cards (< lg) */}
        <div className="divide-y divide-subtle lg:hidden">
          <div className="bg-canvas px-4 py-2.5 text-xs font-medium text-text-secondary">
            {t('settingsModule.rolesSection.mobileShowingForRolePrefix')}{' '}
            <strong className="text-primary-800">{focusedLocalized.name}</strong>
          </div>
          {filteredRows.map((row) => {
            const cell = row.accessByRole[focusedRoleId];
            return (
              <div key={row.id} className="space-y-2 p-4 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                      {getPermissionModuleLabel(row.module, t)}
                    </p>
                    <p className="mt-0.5 font-medium text-text-primary">
                      {getPermissionCapabilityLabel(row, t)}
                    </p>
                  </div>
                  <Badge
                    variant={actionCategoryBadgeVariant[row.actionCategory]}
                    pill={false}
                  >
                    {getPermissionActionCategoryLabel(row.actionCategory, t)}
                  </Badge>
                </div>

                <div>
                  <Badge variant={levelBadgeVariant[cell.level]}>
                    {cell.allowed ? (
                      <Check className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <X className="h-3 w-3" aria-hidden="true" />
                    )}
                    {getPermissionAccessLabel(cell.label, t)}
                  </Badge>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
