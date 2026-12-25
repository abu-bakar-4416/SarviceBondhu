import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Lock,
  MapPin,
  Pencil,
  Phone,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useI18n } from '../../../i18n';
import { Badge, Button, Modal, ModalBody } from '../../../components/ui';
import { toBdTelHref } from '../../../utils/formatters';
import { getApplianceTypeLabel } from '../../appliances/utils/applianceL10n';
import {
  USER_ROLE_BADGE_VARIANT,
  USER_STATUS_BADGE_VARIANT,
  type ShopStaffMember,
} from '../types/settings.types';
import {
  getSettingsAreaLabel,
  getShopUserRoleLabel,
  getShopUserStatusLabel,
  localizeJoinedLabel,
} from '../utils/settingsL10n';

export interface UserDetailsDrawerProps {
  user: ShopStaffMember | null;
  onClose: () => void;
  onEditUser: (user: ShopStaffMember) => void;
  onToggleUserStatus: (user: ShopStaffMember) => void | Promise<void>;
  onToggleTechPaymentPermission: (userId: string) => void | Promise<void>;
  isLiveMode?: boolean;
  canManageStaff?: boolean;
  canManageTechPayment?: boolean;
  actionInFlight?: boolean;
  actionError?: string | null;
}

export function UserDetailsDrawer({
  user,
  onClose,
  onEditUser,
  onToggleUserStatus,
  onToggleTechPaymentPermission,
  isLiveMode = false,
  canManageStaff = true,
  canManageTechPayment = true,
  actionInFlight = false,
  actionError = null,
}: UserDetailsDrawerProps) {
  const { formatDate, formatPhone, t } = useI18n();
  const [confirmSuspendOpen, setConfirmSuspendOpen] = useState(false);

  useEffect(() => {
    setConfirmSuspendOpen(false);
  }, [user?.id]);

  const isOwner = user?.role === 'Owner';
  const isSuspended = user?.status === 'Suspended';

  return (
    <>
      <Modal
        open={Boolean(user)}
        onClose={() => {
          setConfirmSuspendOpen(false);
          onClose();
        }}
        variant="drawer"
        size="md"
        title={user ? user.name : t('settingsModule.userDrawer.titleFallback')}
        description={
          user
            ? t('settingsModule.userDrawer.subtitlePattern', {
                code: user.userCode,
                role: getShopUserRoleLabel(user.role, t),
              })
            : undefined
        }
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            {user ? (
              <div className="flex flex-wrap items-center gap-2">
                {!isLiveMode && (
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    }
                    onClick={() => onEditUser(user)}
                  >
                    {t('settingsModule.userDrawer.editButton')}
                  </Button>
                )}
                {!isOwner && canManageStaff && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={actionInFlight}
                    className={
                      isSuspended
                        ? undefined
                        : 'text-danger-text border-danger-border hover:bg-danger-bg'
                    }
                    leftIcon={
                      isSuspended ? (
                        <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                      )
                    }
                    onClick={() => setConfirmSuspendOpen(true)}
                  >
                    {isSuspended
                      ? t('settingsModule.userDrawer.reactivateButton')
                      : t('settingsModule.userDrawer.suspendButton')}
                  </Button>
                )}
              </div>
            ) : (
              <span />
            )}

            <Button
              variant="secondary"
              disabled={actionInFlight}
              onClick={() => {
                setConfirmSuspendOpen(false);
                onClose();
              }}
            >
              {t('settingsModule.userDrawer.closeButton')}
            </Button>
          </div>
        }
      >
        {user && (
          <ModalBody className="space-y-5">
            {actionError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs text-danger-text"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{actionError}</span>
              </div>
            )}
            <section className="space-y-3 rounded-xl border border-border-default bg-canvas p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={USER_ROLE_BADGE_VARIANT[user.role]}>
                    {getShopUserRoleLabel(user.role, t)}
                  </Badge>
                  <Badge variant={USER_STATUS_BADGE_VARIANT[user.status]} dot>
                    {getShopUserStatusLabel(user.status, t)}
                  </Badge>
                </div>
                <span className="text-xs text-text-muted tabular-nums">
                  {user.userCode}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <div>
                  <a
                    href={toBdTelHref(user.phone)}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-600 hover:underline tabular-nums"
                  >
                    <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {formatPhone(user.phone)}
                  </a>
                </div>

                <p className="flex items-center gap-1.5 text-text-secondary">
                  <MapPin
                    className="h-4 w-4 shrink-0 text-text-muted"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="font-medium text-text-primary">
                      {t('settingsModule.userDrawer.workingAreaLabel')}
                    </strong>{' '}
                    {getSettingsAreaLabel(user.area, t)}
                  </span>
                </p>

                <p className="text-text-muted">
                  {t('settingsModule.userDrawer.memberStatusPrefix')}{' '}
                  {localizeJoinedLabel(user.joinedLabel, t, formatDate)}
                </p>

                {user.notes && (
                  <p className="rounded-lg border border-border-default bg-surface px-3 py-2 text-xs leading-5 text-text-secondary">
                    {user.notes}
                  </p>
                )}
              </div>
            </section>

            {/* Administrative Protections Notice */}
            {isOwner && (
              <div className="flex items-start gap-2 rounded-xl border border-primary-600/20 bg-primary-50 px-3.5 py-2.5 text-xs text-primary-800">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {t('settingsModule.userDrawer.ownerProtectionNotice')}
                </span>
              </div>
            )}

            {/* Technician-Specific Details & Per-Technician Payment Permission */}
            {user.role === 'Technician' && (
              <section className="space-y-3 rounded-xl border border-border-default bg-surface p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {user.canCollectPayment ? (
                      <ShieldCheck
                        className="h-4 w-4 text-success-text"
                        aria-hidden="true"
                      />
                    ) : (
                      <Lock
                        className="h-4 w-4 text-text-muted"
                        aria-hidden="true"
                      />
                    )}
                    <span className="text-sm font-semibold text-text-primary">
                      {t('settingsModule.userDrawer.techPaymentTitle')}
                    </span>
                  </div>

                  {canManageTechPayment && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={actionInFlight}
                      onClick={() => void onToggleTechPaymentPermission(user.id)}
                    >
                      {user.canCollectPayment
                        ? t('settingsModule.userDrawer.techPaymentRestrict')
                        : t('settingsModule.userDrawer.techPaymentAllow')}
                    </Button>
                  )}
                </div>

                <p className="leading-5 text-text-secondary">
                  {user.canCollectPayment
                    ? t('settingsModule.userDrawer.techPaymentEnabledDesc')
                    : t('settingsModule.userDrawer.techPaymentDisabledDesc')}
                </p>

                {user.specializations && user.specializations.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 border-t border-subtle pt-2.5">
                    {user.specializations.map((spec) => (
                      <Badge key={spec} variant="neutral" pill={false}>
                        {getApplianceTypeLabel(spec, t)}
                      </Badge>
                    ))}
                  </div>
                )}
              </section>
            )}

            {user.role === 'Manager' && (
              <section className="space-y-2 rounded-xl border border-border-default bg-surface p-4 text-xs">
                <p className="text-sm font-semibold text-text-primary">
                  {t('settingsModule.userDrawer.managerScopeTitle')}
                </p>
                <p className="leading-5 text-text-secondary">
                  {t('settingsModule.userDrawer.managerScopeDesc')}
                </p>
              </section>
            )}
          </ModalBody>
        )}
      </Modal>

      <Modal
        open={confirmSuspendOpen && Boolean(user)}
        onClose={() => setConfirmSuspendOpen(false)}
        title={
          isSuspended
            ? t('settingsModule.userDrawer.confirmModal.reactivateTitle')
            : t('settingsModule.userDrawer.confirmModal.suspendTitle')
        }
        description={
          user
            ? t('settingsModule.userDrawer.confirmModal.descriptionPattern', {
                name: user.name,
                role: getShopUserRoleLabel(user.role, t),
              })
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setConfirmSuspendOpen(false)}
            >
              {t('settingsModule.userDrawer.confirmModal.cancelButton')}
            </Button>
            <Button
              variant={isSuspended ? 'primary' : 'danger'}
              onClick={() => {
                if (user) onToggleUserStatus(user);
                setConfirmSuspendOpen(false);
              }}
            >
              {isSuspended
                ? t('settingsModule.userDrawer.confirmModal.confirmReactivate')
                : t('settingsModule.userDrawer.confirmModal.confirmSuspend')}
            </Button>
          </>
        }
      >
        <ModalBody>
          <p className="text-sm leading-6 text-text-secondary">
            {isSuspended
              ? t('settingsModule.userDrawer.confirmModal.reactivateBody')
              : t('settingsModule.userDrawer.confirmModal.suspendBody')}
          </p>
        </ModalBody>
      </Modal>
    </>
  );
}
