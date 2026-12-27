import {
  Copy,
  Eye,
  Info,
  Lock,
  MailPlus,
  Phone,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useI18n } from '../../../i18n';
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui';
import { cn } from '../../../utils/cn';
import { toBdTelHref } from '../../../utils/formatters';
import type { LiveStaffInvitation } from '../../technicians/services/techniciansApi';
import {
  USER_ROLE_BADGE_VARIANT,
  USER_STATUS_BADGE_VARIANT,
  type ShopStaffMember,
  type ShopUserRole,
  type ShopUserStatus,
} from '../types/settings.types';
import {
  getSettingsAreaLabel,
  getShopUserRoleLabel,
  getShopUserStatusLabel,
  localizeJoinedLabel,
} from '../utils/settingsL10n';

export type UserRoleFilter = 'All' | ShopUserRole;
export type UserStatusFilter = 'All' | ShopUserStatus;

export interface UserManagementSectionProps {
  allUsers: ShopStaffMember[];
  filteredUsers: ShopStaffMember[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedRole: UserRoleFilter;
  onRoleChange: (value: UserRoleFilter) => void;
  selectedStatus: UserStatusFilter;
  onStatusChange: (value: UserStatusFilter) => void;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  onSelectUser: (user: ShopStaffMember) => void;
  onAddUserClick: () => void;
  isLiveMode?: boolean;
  canManageStaff?: boolean;
  isTechnicianView?: boolean;
  liveInvitations?: LiveStaffInvitation[];
  onCancelInvitation?: (invitationId: string) => void | Promise<void>;
  busyInvitationId?: string | null;
}

const selectClasses =
  'h-10 w-full rounded-lg border border-border-strong bg-surface px-3 text-sm text-text-primary transition-all duration-150 focus:border-primary-600 focus:outline-none focus:ring-3 focus:ring-primary-600/15';

export function UserManagementSection({
  allUsers,
  filteredUsers,
  searchQuery,
  onSearchChange,
  selectedRole,
  onRoleChange,
  selectedStatus,
  onStatusChange,
  hasActiveFilters,
  onClearFilters,
  onSelectUser,
  onAddUserClick,
  isLiveMode = false,
  canManageStaff = true,
  isTechnicianView = false,
  liveInvitations = [],
  onCancelInvitation,
  busyInvitationId = null,
}: UserManagementSectionProps) {
  const { formatNumber, formatDate, formatPhone, t } = useI18n();
  const activeCount = allUsers.filter((u) => u.status === 'Active').length;
  const suspendedCount = allUsers.length - activeCount;
  const managerCount = allUsers.filter((u) => u.role === 'Manager').length;
  const techCount = allUsers.filter((u) => u.role === 'Technician').length;

  return (
    <div className="space-y-5">
      {/* Staff Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-text-secondary">
            {t('settingsModule.userManagement.summary.totalStaff')}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-text-primary tabular-nums">
            {formatNumber(allUsers.length)}
          </p>
          <p className="mt-0.5 text-[11px] text-text-muted">
            {t('settingsModule.userManagement.summary.totalStaffSub')}
          </p>
        </Card>

        <Card className="p-4">
          <p className="text-xs font-medium text-text-secondary">
            {t('settingsModule.userManagement.summary.activeAccounts')}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-success-text tabular-nums">
            {formatNumber(activeCount)}
          </p>
          <p className="mt-0.5 text-[11px] text-text-muted tabular-nums">
            {t('settingsModule.userManagement.summary.suspendedCountPattern', {
              count: formatNumber(suspendedCount),
            })}
          </p>
        </Card>

        <Card className="p-4">
          <p className="text-xs font-medium text-text-secondary">
            {t('settingsModule.userManagement.summary.managers')}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-info-text tabular-nums">
            {formatNumber(managerCount)}
          </p>
          <p className="mt-0.5 text-[11px] text-text-muted">
            {t('settingsModule.userManagement.summary.managersSub')}
          </p>
        </Card>

        <Card className="p-4">
          <p className="text-xs font-medium text-text-secondary">
            {t('settingsModule.userManagement.summary.technicians')}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-text-primary tabular-nums">
            {formatNumber(techCount)}
          </p>
          <p className="mt-0.5 text-[11px] text-text-muted">
            {t('settingsModule.userManagement.summary.techniciansSub')}
          </p>
        </Card>
      </div>

      {/* Search, Filters & Add Staff Action */}
      <Card className="p-4 sm:p-5 space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="flex-1 min-w-0">
            <Input
              label={t('settingsModule.userManagement.searchLabel')}
              placeholder={t('settingsModule.userManagement.searchPlaceholder')}
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
              leftAddon={
                <Search className="h-4 w-4 text-text-muted" aria-hidden="true" />
              }
              rightAddon={
                searchQuery ? (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    aria-label={t(
                      'settingsModule.userManagement.clearSearchAria'
                    )}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-text-muted hover:bg-subtle hover:text-text-primary focus-visible:outline-2 focus-visible:outline-primary-600"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : undefined
              }
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:items-end">
            <div className="w-full lg:w-40">
              <label
                htmlFor="user-role-filter"
                className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
              >
                {t('settingsModule.userManagement.roleLabel')}
              </label>
              <select
                id="user-role-filter"
                value={selectedRole}
                onChange={(event) =>
                  onRoleChange(event.target.value as UserRoleFilter)
                }
                className={selectClasses}
              >
                <option value="All">
                  {t('settingsModule.userManagement.allRoles')}
                </option>
                <option value="Owner">{getShopUserRoleLabel('Owner', t)}</option>
                <option value="Manager">
                  {getShopUserRoleLabel('Manager', t)}
                </option>
                <option value="Technician">
                  {getShopUserRoleLabel('Technician', t)}
                </option>
              </select>
            </div>

            <div className="w-full lg:w-40">
              <label
                htmlFor="user-status-filter"
                className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
              >
                {t('settingsModule.userManagement.statusLabel')}
              </label>
              <select
                id="user-status-filter"
                value={selectedStatus}
                onChange={(event) =>
                  onStatusChange(event.target.value as UserStatusFilter)
                }
                className={selectClasses}
              >
                <option value="All">
                  {t('settingsModule.userManagement.allStatuses')}
                </option>
                <option value="Active">
                  {getShopUserStatusLabel('Active', t)}
                </option>
                <option value="Suspended">
                  {getShopUserStatusLabel('Suspended', t)}
                </option>
              </select>
            </div>

            {hasActiveFilters && (
              <Button
                variant="secondary"
                size="md"
                leftIcon={
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                }
                onClick={onClearFilters}
              >
                {t('settingsModule.userManagement.clearButton')}
              </Button>
            )}

            {canManageStaff && (
              <Button
                variant="primary"
                size="md"
                leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                onClick={onAddUserClick}
                className="shrink-0"
              >
                {isLiveMode
                  ? t('settingsModule.live.inviteButtonLabel')
                  : t('settingsModule.userManagement.addStaffButton')}
              </Button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-subtle pt-3 text-xs text-text-muted">
          <span className="tabular-nums">
            {t('settingsModule.userManagement.showingPattern', {
              shown: formatNumber(filteredUsers.length),
              total: formatNumber(allUsers.length),
            })}
          </span>
          <span>
            {isLiveMode
              ? t('settingsModule.live.staffNoEditProfileNotice')
              : t('settingsModule.userManagement.ownerOnlyHint')}
          </span>
        </div>
      </Card>

      {isLiveMode && !canManageStaff && (
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-xl border border-info-border bg-info-bg px-4 py-3 text-xs text-info-text"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {isTechnicianView
              ? t('settingsModule.live.staffTechScopeNotice')
              : t('settingsModule.live.staffOwnerOnlyNotice')}
          </span>
        </div>
      )}

      {/* Desktop Table */}
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>
                {t('settingsModule.userManagement.table.staffMember')}
              </TableHead>
              <TableHead>
                {t('settingsModule.userManagement.table.mobileNumber')}
              </TableHead>
              <TableHead>{t('settingsModule.userManagement.table.role')}</TableHead>
              <TableHead>
                {t('settingsModule.userManagement.table.workingArea')}
              </TableHead>
              <TableHead>
                {t('settingsModule.userManagement.table.status')}
              </TableHead>
              <TableHead>
                {t('settingsModule.userManagement.table.paymentAccess')}
              </TableHead>
              <TableHead className="text-right">
                {t('settingsModule.userManagement.table.actions')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {allUsers.length === 0 ? (
              <TableEmpty
                colSpan={7}
                title={t('settingsModule.userManagement.empty.noUsersTitle')}
                description={t(
                  'settingsModule.userManagement.empty.noUsersDescription'
                )}
                action={
                  canManageStaff ? (
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                      onClick={onAddUserClick}
                    >
                      {isLiveMode
                        ? t('settingsModule.live.inviteButtonLabel')
                        : t('settingsModule.userManagement.addStaffButton')}
                    </Button>
                  ) : undefined
                }
              />
            ) : filteredUsers.length === 0 ? (
              <TableEmpty
                colSpan={7}
                title={t('settingsModule.userManagement.empty.noMatchTitle')}
                description={t(
                  'settingsModule.userManagement.empty.noMatchDescription'
                )}
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    }
                    onClick={onClearFilters}
                  >
                    {t('settingsModule.userManagement.empty.clearFilters')}
                  </Button>
                }
              />
            ) : (
              filteredUsers.map((user) => (
                <TableRow
                  key={user.id}
                  onClick={() => onSelectUser(user)}
                  className={cn(
                    'cursor-pointer',
                    user.status === 'Suspended' && 'opacity-75'
                  )}
                >
                  <TableCell>
                    <div>
                      <p className="font-semibold text-text-primary">
                        {user.name}
                      </p>
                      <p className="text-xs text-text-muted tabular-nums">
                        {user.userCode} ·{' '}
                        {localizeJoinedLabel(user.joinedLabel, t, formatDate)}
                      </p>
                    </div>
                  </TableCell>

                  <TableCell className="whitespace-nowrap">
                    <a
                      href={toBdTelHref(user.phone)}
                      onClick={(event) => event.stopPropagation()}
                      className="inline-flex items-center gap-1.5 font-medium text-primary-600 hover:underline tabular-nums"
                    >
                      <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {formatPhone(user.phone)}
                    </a>
                  </TableCell>

                  <TableCell className="whitespace-nowrap">
                    <Badge variant={USER_ROLE_BADGE_VARIANT[user.role]}>
                      {getShopUserRoleLabel(user.role, t)}
                    </Badge>
                  </TableCell>

                  <TableCell className="text-xs text-text-secondary">
                    {getSettingsAreaLabel(user.area, t)}
                  </TableCell>

                  <TableCell className="whitespace-nowrap">
                    <Badge variant={USER_STATUS_BADGE_VARIANT[user.status]} dot>
                      {getShopUserStatusLabel(user.status, t)}
                    </Badge>
                  </TableCell>

                  <TableCell className="whitespace-nowrap">
                    {user.role === 'Technician' ? (
                      <Badge
                        variant={user.canCollectPayment ? 'success' : 'neutral'}
                      >
                        {user.canCollectPayment ? (
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <Lock className="h-3 w-3" aria-hidden="true" />
                        )}
                        {user.canCollectPayment
                          ? t(
                              'settingsModule.userManagement.table.techMethodsAllowed'
                            )
                          : t('settingsModule.userManagement.table.restricted')}
                      </Badge>
                    ) : (
                      <Badge variant="success">
                        {t('settingsModule.userManagement.table.all5Methods')}
                      </Badge>
                    )}
                  </TableCell>

                  <TableCell className="text-right whitespace-nowrap">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={t(
                        'settingsModule.userManagement.table.viewDetailsAria',
                        { name: user.name }
                      )}
                      leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelectUser(user);
                      }}
                    >
                      {t('settingsModule.userManagement.table.detailsButton')}
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Mobile Cards */}
      <div className="space-y-3 md:hidden">
        {filteredUsers.length === 0 ? (
          <Card className="px-5 py-10 text-center">
            <Users className="mx-auto h-8 w-8 text-text-muted" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-text-primary">
              {t('settingsModule.userManagement.empty.noMatchTitle')}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {t(
                'settingsModule.userManagement.empty.noMatchMobileDescription'
              )}
            </p>
            {hasActiveFilters && (
              <div className="mt-4">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onClearFilters}
                >
                  {t('settingsModule.userManagement.empty.clearFilters')}
                </Button>
              </div>
            )}
          </Card>
        ) : (
          filteredUsers.map((user) => (
            <Card
              key={user.id}
              className={cn(
                'space-y-3 p-4',
                user.status === 'Suspended' && 'opacity-80'
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-text-primary">
                    {user.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-text-muted tabular-nums">
                    {user.userCode} · {getSettingsAreaLabel(user.area, t)}
                  </p>
                </div>

                <Badge variant={USER_STATUS_BADGE_VARIANT[user.status]} dot>
                  {getShopUserStatusLabel(user.status, t)}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <a
                  href={toBdTelHref(user.phone)}
                  className="inline-flex items-center gap-1.5 font-medium text-primary-600 tabular-nums"
                >
                  <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {formatPhone(user.phone)}
                </a>
                <Badge variant={USER_ROLE_BADGE_VARIANT[user.role]}>
                  {getShopUserRoleLabel(user.role, t)}
                </Badge>
              </div>

              <Button
                variant="secondary"
                size="sm"
                fullWidth
                leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => onSelectUser(user)}
              >
                {t('settingsModule.userManagement.mobile.viewUserDetailsButton')}
              </Button>
            </Card>
          ))
        )}
      </div>

      {isLiveMode && canManageStaff && (
        <Card padded={false}>
          <CardHeader>
            <div className="flex items-center gap-2">
              <MailPlus
                className="h-4 w-4 text-primary-600"
                aria-hidden="true"
              />
              <CardTitle>
                {t('settingsModule.live.invitationsTitle', {
                  count: formatNumber(liveInvitations.length),
                })}
              </CardTitle>
            </div>
            <CardDescription>
              {t('techniciansModule.live.invitationsSubtitle')}
            </CardDescription>
          </CardHeader>
          <div className="divide-y divide-subtle px-5 pb-4">
            {liveInvitations.length === 0 ? (
              <p className="py-4 text-xs text-text-muted">
                {t('settingsModule.live.invitationsEmpty')}
              </p>
            ) : (
              liveInvitations.map((inv) => {
                const isPending = inv.effectiveStatus === 'pending';
                const fullUrl =
                  typeof window !== 'undefined'
                    ? `${window.location.origin}${inv.acceptInvitePath}`
                    : inv.acceptInvitePath;
                return (
                  <div
                    key={inv.id}
                    className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-text-primary">
                          {inv.inviteeName}
                        </span>
                        <Badge
                          variant={
                            inv.targetRole === 'manager' ? 'info' : 'neutral'
                          }
                        >
                          {inv.targetRole === 'manager'
                            ? t('roles.manager')
                            : t('roles.technician')}
                        </Badge>
                        <Badge
                          variant={
                            inv.effectiveStatus === 'pending'
                              ? 'warning'
                              : inv.effectiveStatus === 'accepted'
                                ? 'success'
                                : 'neutral'
                          }
                        >
                          {inv.effectiveStatus}
                        </Badge>
                      </div>
                      <p className="text-xs text-text-muted tabular-nums">
                        {formatPhone(inv.mobileNumber)} ·{' '}
                        <span className="font-mono text-[11px]">
                          {inv.acceptInvitePath}
                        </span>
                      </p>
                    </div>

                    {isPending && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Button
                          variant="secondary"
                          size="sm"
                          leftIcon={
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          }
                          onClick={() => {
                            if (
                              typeof navigator !== 'undefined' &&
                              navigator.clipboard
                            ) {
                              void navigator.clipboard.writeText(fullUrl);
                            }
                          }}
                        >
                          {t('techniciansModule.live.copyLinkButton')}
                        </Button>
                        {onCancelInvitation && (
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={busyInvitationId === inv.id}
                            className="text-danger-text border-danger-border hover:bg-danger-bg"
                            onClick={() => void onCancelInvitation(inv.id)}
                          >
                            {t('techniciansModule.live.cancelInviteButton')}
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
