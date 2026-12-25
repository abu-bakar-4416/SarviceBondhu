import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Info,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useI18n, type SupportedLocale } from '../../../i18n';
import type { DbMemberRole, DbSupportSessionStatus } from '../../../types/database.types';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Modal,
  ModalBody,
  type BadgeVariant,
} from '../../../components/ui';
import type { LiveSupportSession } from '../services/settingsApi';
import type {
  SupportAccessRequest,
  SupportAccessStatus,
} from '../types/settings.types';
import {
  getSupportAccessStatusLabel,
  localizeSupportExpiresLabel,
  localizeSupportTimestamp,
} from '../utils/settingsL10n';
import { LanguageSelectorCard } from './LanguageSelectorCard';

export interface SupportAndPreferencesSectionProps {
  supportRequest: SupportAccessRequest;
  onUpdateSupportStatus: (nextStatus: SupportAccessStatus) => void;
  shopName: string;
  onLanguageChanged?: (nextLocale: SupportedLocale, noticeText: string) => void;
  isLiveMode?: boolean;
  memberRole?: DbMemberRole;
  liveSessions?: LiveSupportSession[];
  onReviewLiveSupport?: (sessionId: string, approve: boolean) => Promise<void>;
  onRevokeLiveSupport?: (sessionId: string) => Promise<void>;
  supportActionInFlight?: boolean;
  supportError?: string | null;
}

function getLiveSessionStatusBadge(
  status: DbSupportSessionStatus,
  t: ReturnType<typeof useI18n>['t']
): { variant: BadgeVariant; label: string } {
  switch (status) {
    case 'active':
      return {
        variant: 'info',
        label: t('settingsModule.supportAccess.statuses.active'),
      };
    case 'requested':
      return {
        variant: 'warning',
        label: t('settingsModule.supportAccess.statuses.requested'),
      };
    case 'revoked_by_owner':
      return {
        variant: 'neutral',
        label: t('settingsModule.supportAccess.statuses.revoked'),
      };
    case 'rejected':
      return {
        variant: 'danger',
        label: t('settingsModule.supportAccess.statuses.rejected'),
      };
    case 'closed_by_admin':
      return {
        variant: 'neutral',
        label: t('settingsModule.live.supportClosedByAdminBadge'),
      };
    case 'expired':
    default:
      return {
        variant: 'neutral',
        label: t('settingsModule.live.supportExpiredBadge'),
      };
  }
}

export function SupportAndPreferencesSection({
  supportRequest,
  onUpdateSupportStatus,
  shopName,
  onLanguageChanged,
  isLiveMode = false,
  memberRole,
  liveSessions = [],
  onReviewLiveSupport,
  onRevokeLiveSupport,
  supportActionInFlight = false,
  supportError = null,
}: SupportAndPreferencesSectionProps) {
  const { locale, formatDateTime, formatNumber, t } = useI18n();
  const [confirmAction, setConfirmAction] = useState<
    'Approve' | 'Revoke' | 'Reject' | null
  >(null);
  const [targetLiveSession, setTargetLiveSession] =
    useState<LiveSupportSession | null>(null);

  const isOwner = !isLiveMode || memberRole === 'owner';
  const primaryLiveSession =
    liveSessions.find((s) => s.effectiveStatus === 'active') ??
    liveSessions.find((s) => s.effectiveStatus === 'requested') ??
    liveSessions[0] ??
    null;

  const liveRoleDisplay =
    memberRole === 'owner'
      ? t('roles.owner')
      : memberRole === 'manager'
        ? t('roles.manager')
        : t('roles.technician');

  const handleConfirm = async () => {
    if (isLiveMode) {
      if (!targetLiveSession || supportActionInFlight) return;
      try {
        if (confirmAction === 'Approve') {
          await onReviewLiveSupport?.(targetLiveSession.id, true);
        } else if (confirmAction === 'Reject') {
          await onReviewLiveSupport?.(targetLiveSession.id, false);
        } else if (confirmAction === 'Revoke') {
          await onRevokeLiveSupport?.(targetLiveSession.id);
        }
        setConfirmAction(null);
        setTargetLiveSession(null);
      } catch {
        // Error surfaced in parent banner & drawer state
      }
      return;
    }

    if (confirmAction === 'Approve') {
      onUpdateSupportStatus('Active');
    } else if (confirmAction === 'Revoke') {
      onUpdateSupportStatus('Revoked');
    } else if (confirmAction === 'Reject') {
      onUpdateSupportStatus('Rejected');
    }
    setConfirmAction(null);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <LanguageSelectorCard onLanguageChanged={onLanguageChanged} />
        <p className="flex items-center gap-1.5 px-1 text-xs text-text-muted">
          <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t('settingsModule.live.preferenceScopeHint')}</span>
        </p>
      </div>

      {/* Super Admin Support Access Approval */}
      {isLiveMode ? (
        <Card padded={false}>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle>{t('settings.supportCard.title')}</CardTitle>
                  <Badge variant="neutral" pill={false}>
                    {t('settingsModule.live.serverPersistedBadge')}
                  </Badge>
                </div>
                <CardDescription className="mt-1">
                  {t('settings.supportCard.description')}
                </CardDescription>
              </div>

              {isOwner && primaryLiveSession && (
                <Badge
                  variant={
                    getLiveSessionStatusBadge(
                      primaryLiveSession.effectiveStatus,
                      t
                    ).variant
                  }
                  dot
                >
                  {
                    getLiveSessionStatusBadge(
                      primaryLiveSession.effectiveStatus,
                      t
                    ).label
                  }
                </Badge>
              )}
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {supportError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs text-danger-text"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{supportError}</span>
              </div>
            )}

            {!isOwner ? (
              <div className="flex items-start gap-2.5 rounded-xl border border-border-default bg-canvas px-4 py-3 text-xs text-text-secondary">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
                <span>{t('settingsModule.live.supportOwnerOnlyNotice')}</span>
              </div>
            ) : !primaryLiveSession ? (
              <div className="rounded-xl border border-dashed border-border-strong bg-canvas px-4 py-6 text-center space-y-1.5">
                <ShieldCheck
                  className="mx-auto h-6 w-6 text-primary-600"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-text-primary">
                  {t('settingsModule.live.supportEmptyTitle')}
                </p>
                <p className="mx-auto max-w-lg text-xs leading-5 text-text-muted">
                  {t('settingsModule.live.supportEmptyBody')}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {liveSessions.map((session) => {
                  const statusBadge = getLiveSessionStatusBadge(
                    session.effectiveStatus,
                    t
                  );
                  return (
                    <div
                      key={session.id}
                      className="rounded-xl border border-border-default bg-canvas p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-text-primary tabular-nums">
                          {t('settingsModule.supportAccess.requestLinePattern', {
                            code: session.requestCode,
                            requester: session.requestedBy,
                          })}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-text-muted tabular-nums">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            {formatDateTime(session.createdAt)}
                          </span>
                          <Badge variant={statusBadge.variant} dot>
                            {statusBadge.label}
                          </Badge>
                        </div>
                      </div>

                      <p className="text-xs leading-5 text-text-secondary">
                        <strong className="font-medium text-text-primary">
                          {t('settingsModule.supportAccess.reasonPrefix')}
                        </strong>{' '}
                        {session.reason}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-text-muted">
                        <span className="inline-flex items-center gap-1">
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          {t('settingsModule.supportAccess.accessModePrefix')}{' '}
                          <strong className="text-text-primary">
                            {t('settingsModule.supportAccess.readOnlyValue')}
                          </strong>
                        </span>
                        <span>
                          {t('settingsModule.supportAccess.maxDurationPrefix')}{' '}
                          <strong className="text-text-primary">
                            {formatNumber(60)}{' '}
                            {t('settingsModule.supportAccess.minutesSuffix')}
                          </strong>
                        </span>
                      </div>

                      {session.effectiveStatus === 'active' &&
                        session.expiresAt && (
                          <div
                            role="status"
                            className="flex items-center justify-between gap-3 rounded-lg border border-info-border bg-info-bg px-3.5 py-2.5 text-xs text-info-text"
                          >
                            <span className="inline-flex items-center gap-2">
                              <ShieldCheck
                                className="h-4 w-4 shrink-0"
                                aria-hidden="true"
                              />
                              {t(
                                'settingsModule.supportAccess.activeSessionBannerPattern',
                                {
                                  expires: `${t('settingsModule.live.supportExpiresAtPrefix')} ${formatDateTime(session.expiresAt)}`,
                                }
                              )}{' '}
                              {t(
                                'settingsModule.supportAccess.activeSessionLogNotice'
                              )}
                            </span>
                          </div>
                        )}

                      <div className="flex flex-wrap items-center gap-2.5">
                        {session.effectiveStatus === 'requested' && (
                          <>
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={supportActionInFlight}
                              leftIcon={
                                <CheckCircle2
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              }
                              onClick={() => {
                                setTargetLiveSession(session);
                                setConfirmAction('Approve');
                              }}
                            >
                              {t('settings.supportCard.approveButton')}
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={supportActionInFlight}
                              className="text-danger-text border-danger-border hover:bg-danger-bg"
                              leftIcon={
                                <XCircle
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              }
                              onClick={() => {
                                setTargetLiveSession(session);
                                setConfirmAction('Reject');
                              }}
                            >
                              {t('settings.supportCard.rejectButton')}
                            </Button>
                          </>
                        )}

                        {session.effectiveStatus === 'active' && (
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={supportActionInFlight}
                            leftIcon={
                              <ShieldAlert
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            }
                            onClick={() => {
                              setTargetLiveSession(session);
                              setConfirmAction('Revoke');
                            }}
                          >
                            {t('settings.supportCard.revokeButton')}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card padded={false}>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>{t('settings.supportCard.title')}</CardTitle>
                <CardDescription>
                  {t('settings.supportCard.description')}
                </CardDescription>
              </div>

              <Badge
                variant={
                  supportRequest.status === 'Active'
                    ? 'info'
                    : supportRequest.status === 'Requested'
                      ? 'warning'
                      : supportRequest.status === 'Revoked'
                        ? 'neutral'
                        : 'danger'
                }
                dot
              >
                {getSupportAccessStatusLabel(supportRequest.status, t)}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="rounded-xl border border-border-default bg-canvas p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-text-primary tabular-nums">
                  {t('settingsModule.supportAccess.requestLinePattern', {
                    code: supportRequest.requestCode,
                    requester: supportRequest.requestedBy,
                  })}
                </span>
                <span className="inline-flex items-center gap-1 text-text-muted tabular-nums">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {localizeSupportTimestamp(
                    supportRequest.requestedAt,
                    locale,
                    t
                  )}
                </span>
              </div>

              <p className="text-xs leading-5 text-text-secondary">
                <strong className="font-medium text-text-primary">
                  {t('settingsModule.supportAccess.reasonPrefix')}
                </strong>{' '}
                {supportRequest.reason}
              </p>

              <div className="flex flex-wrap items-center gap-3 text-xs text-text-muted">
                <span className="inline-flex items-center gap-1">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('settingsModule.supportAccess.accessModePrefix')}{' '}
                  <strong className="text-text-primary">
                    {t('settingsModule.supportAccess.readOnlyValue')}
                  </strong>
                </span>
                <span>
                  {t('settingsModule.supportAccess.maxDurationPrefix')}{' '}
                  <strong className="text-text-primary">
                    {formatNumber(supportRequest.maxDurationMinutes)}{' '}
                    {t('settingsModule.supportAccess.minutesSuffix')}
                  </strong>
                </span>
              </div>

              {supportRequest.status === 'Active' && (
                <div
                  role="status"
                  className="flex items-center justify-between gap-3 rounded-lg border border-info-border bg-info-bg px-3.5 py-2.5 text-xs text-info-text"
                >
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {t(
                      'settingsModule.supportAccess.activeSessionBannerPattern',
                      {
                        expires: localizeSupportExpiresLabel(
                          supportRequest.expiresLabel,
                          locale,
                          t
                        ),
                      }
                    )}{' '}
                    {t('settingsModule.supportAccess.activeSessionLogNotice')}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {supportRequest.status === 'Requested' && (
                <>
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    }
                    onClick={() => setConfirmAction('Approve')}
                  >
                    {t('settings.supportCard.approveButton')}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="text-danger-text border-danger-border hover:bg-danger-bg"
                    leftIcon={
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    }
                    onClick={() => setConfirmAction('Reject')}
                  >
                    {t('settings.supportCard.rejectButton')}
                  </Button>
                </>
              )}

              {supportRequest.status === 'Active' && (
                <Button
                  variant="danger"
                  size="sm"
                  leftIcon={
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  }
                  onClick={() => setConfirmAction('Revoke')}
                >
                  {t('settings.supportCard.revokeButton')}
                </Button>
              )}

              {(supportRequest.status === 'Revoked' ||
                supportRequest.status === 'Rejected') && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setConfirmAction('Approve')}
                >
                  {t('settings.supportCard.grantNewButton')}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Account Preferences & Security Summary */}
      <Card padded={false}>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>{t('settings.preferencesCard.title')}</CardTitle>
              <CardDescription>
                {t('settings.preferencesCard.description')}
              </CardDescription>
            </div>
            <Badge variant="neutral" pill={false}>
              {t('settingsModule.live.localPreferenceBadge')}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-border-default bg-canvas p-4 space-y-1">
              <p className="text-xs font-medium text-text-muted">
                {t('settings.preferencesCard.activeShopLabel')}
              </p>
              <p className="text-sm font-semibold text-text-primary">
                {shopName}
              </p>
              <p className="text-xs text-text-secondary">
                {isLiveMode
                  ? t('settingsModule.live.liveRolePattern', {
                      role: liveRoleDisplay,
                    })
                  : t('settings.preferencesCard.demoRoleLabel')}
              </p>
            </div>

            <div className="rounded-xl border border-border-default bg-canvas p-4 space-y-1">
              <p className="text-xs font-medium text-text-muted">
                {t('settings.preferencesCard.regionalFormatLabel')}
              </p>
              <p className="text-sm font-semibold text-text-primary">
                {t('settings.preferencesCard.regionalFormatValue')}
              </p>
              <p className="text-xs text-text-secondary">
                {t('settings.preferencesCard.regionalFormatHint')}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-border-default bg-surface p-4 text-xs">
            <KeyRound
              className="mt-0.5 h-4 w-4 shrink-0 text-primary-600"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-semibold text-text-primary">
                {t('settings.preferencesCard.authPolicyTitle')}
              </p>
              <p className="leading-5 text-text-secondary">
                {t('settings.preferencesCard.authPolicyBody')}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Confirmation Dialog for Support Access */}
      <Modal
        open={Boolean(confirmAction)}
        onClose={
          supportActionInFlight
            ? () => {}
            : () => {
                setConfirmAction(null);
                setTargetLiveSession(null);
              }
        }
        title={
          confirmAction === 'Approve'
            ? t('settingsModule.supportAccess.modal.approveTitle')
            : confirmAction === 'Revoke'
              ? t('settingsModule.supportAccess.modal.revokeTitle')
              : t('settingsModule.supportAccess.modal.rejectTitle')
        }
        description={t('settingsModule.supportAccess.modal.descriptionPattern', {
          code: isLiveMode
            ? (targetLiveSession?.requestCode ?? '')
            : supportRequest.requestCode,
          requester: isLiveMode
            ? (targetLiveSession?.requestedBy ?? '')
            : supportRequest.requestedBy,
        })}
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={supportActionInFlight}
              onClick={() => {
                setConfirmAction(null);
                setTargetLiveSession(null);
              }}
            >
              {t('settingsModule.supportAccess.modal.cancelButton')}
            </Button>
            <Button
              variant={confirmAction === 'Approve' ? 'primary' : 'danger'}
              disabled={supportActionInFlight}
              onClick={() => void handleConfirm()}
            >
              {supportActionInFlight
                ? t('settingsModule.live.supportReviewSaving')
                : confirmAction === 'Approve'
                  ? t('settingsModule.supportAccess.modal.confirmApprove')
                  : confirmAction === 'Revoke'
                    ? t('settingsModule.supportAccess.modal.confirmRevoke')
                    : t('settingsModule.supportAccess.modal.confirmReject')}
            </Button>
          </>
        }
      >
        <ModalBody>
          <p className="text-sm leading-6 text-text-secondary">
            {confirmAction === 'Approve'
              ? t('settingsModule.supportAccess.modal.approveBody')
              : confirmAction === 'Revoke'
                ? t('settingsModule.supportAccess.modal.revokeBody')
                : t('settingsModule.supportAccess.modal.rejectBody')}
          </p>
        </ModalBody>
      </Modal>
    </div>
  );
}
