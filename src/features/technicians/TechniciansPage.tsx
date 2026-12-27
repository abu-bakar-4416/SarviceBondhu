import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import {
  AlertCircle,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Info,
  Mail,
  RotateCcw,
  Shield,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Input,
  Modal,
  ModalBody,
} from '../../components/ui';
import { useI18n } from '../../i18n';
import type { DbInviteStatus, DbMemberRole } from '../../types/database.types';
import { toBdTelHref } from '../../utils/formatters';
import { normalizeBdPhone, type CustomerRecord } from '../customers';
import { MOCK_CUSTOMERS_DATA } from '../customers';
import {
  MOCK_SERVICE_JOBS_DATA,
  type ServiceJobRecord,
} from '../service-jobs';
import { TechnicianDetailsDrawer } from './components/TechnicianDetailsDrawer';
import { TechnicianFormModal } from './components/TechnicianFormModal';
import { TechnicianListSection } from './components/TechnicianListSection';
import {
  TechniciansFilterBar,
  type AccountStatusFilter,
  type AvailabilityFilter,
  type PaymentPermissionFilter,
  type SpecializationFilter,
} from './components/TechniciansFilterBar';
import { TechniciansHeader } from './components/TechniciansHeader';
import { TechnicianSummaryCards } from './components/TechnicianSummaryCards';
import { MOCK_TECHNICIANS_DATA } from './data/mockTechniciansData';
import {
  cancelShopStaffInvitation,
  fetchShopStaffInvitations,
  fetchShopStaffMembers,
  inviteShopStaff,
  reactivateShopStaff,
  resolveTechniciansErrorMessage,
  setTechnicianPaymentPermission,
  suspendShopStaff,
  toTechnicianRecord,
  type InviteStaffPayload,
  type LiveShopStaffMember,
  type LiveStaffInvitation,
} from './services/techniciansApi';
import type {
  TechnicianFormValues,
  TechnicianRecord,
} from './types/technician.types';

export interface TechniciansLiveContext {
  organizationId: string;
  shopName: string;
  memberRole: DbMemberRole;
  memberId?: string;
}

export interface TechniciansRepositoryAdapter {
  fetchShopStaffMembers: typeof fetchShopStaffMembers;
  fetchShopStaffInvitations: typeof fetchShopStaffInvitations;
  inviteShopStaff: typeof inviteShopStaff;
  cancelShopStaffInvitation: typeof cancelShopStaffInvitation;
  suspendShopStaff: typeof suspendShopStaff;
  reactivateShopStaff: typeof reactivateShopStaff;
  setTechnicianPaymentPermission: typeof setTechnicianPaymentPermission;
}

const DEFAULT_TECHNICIANS_REPOSITORY: TechniciansRepositoryAdapter = {
  fetchShopStaffMembers,
  fetchShopStaffInvitations,
  inviteShopStaff,
  cancelShopStaffInvitation,
  suspendShopStaff,
  reactivateShopStaff,
  setTechnicianPaymentPermission,
};

export interface TechniciansPageProps {
  technicians?: TechnicianRecord[];
  onTechniciansChange?: Dispatch<SetStateAction<TechnicianRecord[]>>;
  serviceJobs?: ServiceJobRecord[];
  customers?: CustomerRecord[];
  liveContext?: TechniciansLiveContext | null;
  onRefreshRelated?: () => Promise<void>;
  repository?: TechniciansRepositoryAdapter;
  onNavigateToJob?: (jobId: string) => void;
}

type TechnicianNoticeState =
  | { kind: 'updated' | 'suspended' | 'reactivated' | 'paymentEnabled' | 'paymentRestricted'; name: string }
  | { kind: 'added'; name: string; code: string }
  | { kind: 'invited'; name: string; role: string; link: string }
  | { kind: 'inviteCancelled' };

const INVITE_STATUS_BADGE: Record<
  DbInviteStatus,
  'warning' | 'success' | 'neutral' | 'danger'
> = {
  pending: 'warning',
  accepted: 'success',
  expired: 'neutral',
  cancelled: 'danger',
};

export function TechniciansPage({
  technicians: controlledTechnicians,
  onTechniciansChange,
  serviceJobs: controlledJobs,
  customers: controlledCustomers,
  liveContext = null,
  onRefreshRelated,
  repository = DEFAULT_TECHNICIANS_REPOSITORY,
  onNavigateToJob,
}: TechniciansPageProps) {
  const { t, formatDate, formatNumber, formatPhone } = useI18n();
  const isLiveMode = Boolean(liveContext);

  const [internalTechnicians, setInternalTechnicians] = useState<
    TechnicianRecord[]
  >(MOCK_TECHNICIANS_DATA);
  const demoTechnicians = controlledTechnicians ?? internalTechnicians;
  const setTechnicians = onTechniciansChange ?? setInternalTechnicians;

  // Live state (strictly isolated from demo state)
  const [liveStaffMembers, setLiveStaffMembers] = useState<
    LiveShopStaffMember[]
  >([]);
  const [liveInvitations, setLiveInvitations] = useState<LiveStaffInvitation[]>(
    []
  );
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const fetchSeqRef = useRef(0);

  const [drawerActionInFlight, setDrawerActionInFlight] = useState<
    'suspend' | 'reactivate' | 'paymentPermission' | null
  >(null);
  const [drawerActionError, setDrawerActionError] = useState<string | null>(
    null
  );
  const [cancellingInviteId, setCancellingInviteId] = useState<string | null>(
    null
  );
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);

  // Staff directory suspend modal (for non-technician Managers managed by Owner)
  const [staffStatusTarget, setStaffStatusTarget] =
    useState<LiveShopStaffMember | null>(null);
  const [staffSuspendReason, setStaffSuspendReason] = useState('');
  const [staffSuspendError, setStaffSuspendError] = useState<string | null>(
    null
  );
  const [staffActionBusy, setStaffActionBusy] = useState(false);

  const serviceJobs = isLiveMode
    ? (controlledJobs ?? [])
    : (controlledJobs ?? MOCK_SERVICE_JOBS_DATA);
  const customers = isLiveMode
    ? (controlledCustomers ?? [])
    : (controlledCustomers ?? MOCK_CUSTOMERS_DATA);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAvailability, setSelectedAvailability] =
    useState<AvailabilityFilter>('All');
  const [selectedAccountStatus, setSelectedAccountStatus] =
    useState<AccountStatusFilter>('All');
  const [selectedSpecialization, setSelectedSpecialization] =
    useState<SpecializationFilter>('All');
  const [selectedPaymentPermission, setSelectedPaymentPermission] =
    useState<PaymentPermissionFilter>('All');

  const [selectedTechnicianId, setSelectedTechnicianId] = useState<
    string | null
  >(null);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingTechnician, setEditingTechnician] =
    useState<TechnicianRecord | null>(null);
  const [notice, setNotice] = useState<TechnicianNoticeState | null>(null);

  const liveOrgId = liveContext?.organizationId ?? null;
  const liveMemberRole = liveContext?.memberRole;
  const tRef = useRef(t);
  tRef.current = t;

  const loadLiveStaff = useCallback(async () => {
    if (!liveOrgId) return;
    const seq = ++fetchSeqRef.current;
    setLiveLoading(true);
    setLiveError(null);
    try {
      const [membersData, invitesData] = await Promise.all([
        repository.fetchShopStaffMembers(liveOrgId),
        repository.fetchShopStaffInvitations(liveOrgId, {
          memberRole: liveMemberRole,
        }),
      ]);
      if (seq !== fetchSeqRef.current) return;
      setLiveStaffMembers(membersData);
      setLiveInvitations(invitesData);
    } catch (err) {
      if (seq !== fetchSeqRef.current) return;
      setLiveStaffMembers([]);
      setLiveInvitations([]);
      setLiveError(resolveTechniciansErrorMessage(err, tRef.current));
    } finally {
      if (seq === fetchSeqRef.current) {
        setLiveLoading(false);
      }
    }
  }, [liveMemberRole, liveOrgId, repository]);

  useEffect(() => {
    if (!isLiveMode || !liveContext?.organizationId) {
      setLiveStaffMembers([]);
      setLiveInvitations([]);
      setLiveLoading(false);
      setLiveError(null);
      return;
    }
    void loadLiveStaff();
  }, [isLiveMode, liveContext?.organizationId, loadLiveStaff]);

  const technicians = useMemo(() => {
    if (!isLiveMode) return demoTechnicians;
    return liveStaffMembers
      .filter((member) => member.role === 'technician')
      .map(toTechnicianRecord);
  }, [demoTechnicians, isLiveMode, liveStaffMembers]);

  const canManageStaff = !isLiveMode || liveContext?.memberRole === 'owner';

  const customerMap = useMemo(
    () => new Map(customers.map((c) => [c.id, c])),
    [customers]
  );

  const filteredTechnicians = useMemo(() => {
    const trimmed = searchQuery.trim().toLowerCase();
    const compactPhoneQuery = normalizeBdPhone(trimmed);

    return technicians.filter((tech) => {
      if (
        selectedAvailability !== 'All' &&
        tech.availability !== selectedAvailability
      ) {
        return false;
      }

      if (
        selectedAccountStatus !== 'All' &&
        tech.accountStatus !== selectedAccountStatus
      ) {
        return false;
      }

      if (
        selectedSpecialization !== 'All' &&
        !tech.specializations.includes(selectedSpecialization)
      ) {
        return false;
      }

      if (
        selectedPaymentPermission === 'Allowed' &&
        !tech.canCollectPayment
      ) {
        return false;
      }

      if (
        selectedPaymentPermission === 'Restricted' &&
        tech.canCollectPayment
      ) {
        return false;
      }

      if (!trimmed) {
        return true;
      }

      const matchesName = tech.name.toLowerCase().includes(trimmed);
      const matchesId =
        tech.id.toLowerCase().includes(trimmed) ||
        tech.technicianCode.toLowerCase().includes(trimmed);
      const matchesArea = tech.currentArea.toLowerCase().includes(trimmed);
      const matchesSpec = tech.specializations.some((spec) =>
        spec.toLowerCase().includes(trimmed)
      );
      const matchesPhone =
        compactPhoneQuery.length > 0 &&
        normalizeBdPhone(tech.phone).includes(compactPhoneQuery);

      return (
        matchesName ||
        matchesId ||
        matchesArea ||
        matchesSpec ||
        matchesPhone
      );
    });
  }, [
    technicians,
    searchQuery,
    selectedAvailability,
    selectedAccountStatus,
    selectedSpecialization,
    selectedPaymentPermission,
  ]);

  const selectedTechnician = useMemo(
    () => technicians.find((t) => t.id === selectedTechnicianId) ?? null,
    [technicians, selectedTechnicianId]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedAvailability !== 'All' ||
    selectedAccountStatus !== 'All' ||
    selectedSpecialization !== 'All' ||
    selectedPaymentPermission !== 'All';

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedAvailability('All');
    setSelectedAccountStatus('All');
    setSelectedSpecialization('All');
    setSelectedPaymentPermission('All');
  };

  const handleOpenAddModal = () => {
    if (!canManageStaff) return;
    setEditingTechnician(null);
    setFormModalOpen(true);
  };

  const handleOpenEditModal = (technician: TechnicianRecord) => {
    if (isLiveMode) return;
    setSelectedTechnicianId(null);
    setEditingTechnician(technician);
    setFormModalOpen(true);
  };

  const handleSubmitTechnician = (
    values: TechnicianFormValues,
    editingTechnicianId?: string
  ) => {
    if (isLiveMode) return;

    if (editingTechnicianId) {
      setTechnicians((prev) =>
        prev.map((tech) =>
          tech.id === editingTechnicianId
            ? {
                ...tech,
                name: values.name,
                phone: values.phone,
                specializations: values.specializations,
                availability: values.availability,
                currentArea: values.currentArea,
                canCollectPayment: values.canCollectPayment,
                notes: values.notes || undefined,
              }
            : tech
        )
      );
      setNotice({
        kind: 'updated',
        name: values.name,
      });
      return;
    }

    const nextNumber = 101 + technicians.length;
    const newTech: TechnicianRecord = {
      id: `tech-${technicians.length + 1}-${Date.now()}`,
      technicianCode: `TECH-${nextNumber}`,
      name: values.name,
      phone: values.phone,
      specializations: values.specializations,
      activeJobsCount: 0,
      completedThisMonth: 0,
      availability: values.availability,
      currentArea: values.currentArea,
      accountStatus: 'Active',
      canCollectPayment: values.canCollectPayment,
      notes: values.notes || undefined,
    };

    setTechnicians((prev) => [newTech, ...prev]);
    setNotice({
      kind: 'added',
      name: newTech.name,
      code: newTech.technicianCode,
    });
  };

  const handleSubmitLiveInvite = async (payload: InviteStaffPayload) => {
    if (!isLiveMode || !liveContext) return;
    try {
      const result = await repository.inviteShopStaff(
        liveContext.organizationId,
        payload
      );
      await loadLiveStaff();
      setNotice({
        kind: 'invited',
        name: payload.name,
        role:
          payload.targetRole === 'manager'
            ? t('roles.manager')
            : t('roles.technician'),
        link: result.acceptInvitePath,
      });
    } catch (err) {
      throw new Error(resolveTechniciansErrorMessage(err, t));
    }
  };

  const handleToggleAccountStatus = async (
    target: TechnicianRecord,
    reason?: string
  ) => {
    if (!isLiveMode || !liveContext) {
      const nextStatus =
        target.accountStatus === 'Active' ? 'Suspended' : 'Active';
      setTechnicians((prev) =>
        prev.map((tech) =>
          tech.id === target.id ? { ...tech, accountStatus: nextStatus } : tech
        )
      );
      setNotice({
        kind: nextStatus === 'Suspended' ? 'suspended' : 'reactivated',
        name: target.name,
      });
      return;
    }

    const isSuspending = target.accountStatus === 'Active';
    setDrawerActionInFlight(isSuspending ? 'suspend' : 'reactivate');
    setDrawerActionError(null);
    try {
      if (isSuspending) {
        await repository.suspendShopStaff(
          liveContext.organizationId,
          target.id,
          reason ?? ''
        );
      } else {
        await repository.reactivateShopStaff(
          liveContext.organizationId,
          target.id
        );
      }
      await Promise.all([
        loadLiveStaff(),
        onRefreshRelated ? onRefreshRelated() : Promise.resolve(),
      ]);
      setNotice({
        kind: isSuspending ? 'suspended' : 'reactivated',
        name: target.name,
      });
    } catch (err) {
      const message = resolveTechniciansErrorMessage(err, t);
      setDrawerActionError(message);
      throw err;
    } finally {
      setDrawerActionInFlight(null);
    }
  };

  const handleTogglePaymentPermission = async (target: TechnicianRecord) => {
    if (!isLiveMode || !liveContext) {
      const nextAllowed = !target.canCollectPayment;
      setTechnicians((prev) =>
        prev.map((tech) =>
          tech.id === target.id
            ? { ...tech, canCollectPayment: nextAllowed }
            : tech
        )
      );
      setNotice({
        kind: nextAllowed ? 'paymentEnabled' : 'paymentRestricted',
        name: target.name,
      });
      return;
    }

    const nextAllowed = !target.canCollectPayment;
    setDrawerActionInFlight('paymentPermission');
    setDrawerActionError(null);
    try {
      await repository.setTechnicianPaymentPermission(
        liveContext.organizationId,
        target.id,
        nextAllowed
      );
      await loadLiveStaff();
      setNotice({
        kind: nextAllowed ? 'paymentEnabled' : 'paymentRestricted',
        name: target.name,
      });
    } catch (err) {
      setDrawerActionError(resolveTechniciansErrorMessage(err, t));
    } finally {
      setDrawerActionInFlight(null);
    }
  };

  const handleCancelInvitation = async (invitation: LiveStaffInvitation) => {
    if (!isLiveMode || !liveContext || cancellingInviteId) return;
    setCancellingInviteId(invitation.id);
    setLiveError(null);
    try {
      await repository.cancelShopStaffInvitation(
        liveContext.organizationId,
        invitation.id
      );
      await loadLiveStaff();
      setNotice({ kind: 'inviteCancelled' });
    } catch (err) {
      setLiveError(resolveTechniciansErrorMessage(err, t));
    } finally {
      setCancellingInviteId(null);
    }
  };

  const handleCopyInviteLink = async (invitation: LiveStaffInvitation) => {
    const fullUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${invitation.acceptInvitePath}`
        : invitation.acceptInvitePath;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(fullUrl);
        setCopiedInviteId(invitation.id);
        setTimeout(() => setCopiedInviteId(null), 2000);
      }
    } catch {
      // Clipboard API may be unavailable in restricted contexts; link remains visible
    }
  };

  const handleConfirmStaffDirectoryStatus = async () => {
    if (!liveContext || !staffStatusTarget || staffActionBusy) return;
    const isSuspending = staffStatusTarget.accountStatus === 'Active';
    if (isSuspending && !staffSuspendReason.trim()) {
      setStaffSuspendError(t('techniciansModule.live.suspendReasonRequired'));
      return;
    }

    setStaffActionBusy(true);
    setLiveError(null);
    try {
      if (isSuspending) {
        await repository.suspendShopStaff(
          liveContext.organizationId,
          staffStatusTarget.id,
          staffSuspendReason.trim()
        );
      } else {
        await repository.reactivateShopStaff(
          liveContext.organizationId,
          staffStatusTarget.id
        );
      }
      await Promise.all([
        loadLiveStaff(),
        onRefreshRelated ? onRefreshRelated() : Promise.resolve(),
      ]);
      setNotice({
        kind: isSuspending ? 'suspended' : 'reactivated',
        name: staffStatusTarget.name,
      });
      setStaffStatusTarget(null);
      setStaffSuspendReason('');
      setStaffSuspendError(null);
    } catch (err) {
      setLiveError(resolveTechniciansErrorMessage(err, t));
      setStaffStatusTarget(null);
    } finally {
      setStaffActionBusy(false);
    }
  };

  const noticeText = useMemo(() => {
    if (!notice) return null;
    switch (notice.kind) {
      case 'added':
        return t('techniciansModule.notices.added', {
          name: notice.name,
          code: notice.code,
        });
      case 'invited':
        return t('techniciansModule.live.notices.invited', {
          name: notice.name,
          role: notice.role,
          link: notice.link,
        });
      case 'inviteCancelled':
        return t('techniciansModule.live.notices.inviteCancelled');
      default:
        return t(`techniciansModule.notices.${notice.kind}`, {
          name: notice.name,
        });
    }
  }, [notice, t]);

  const roleRoleNoticeText = useMemo(() => {
    if (!isLiveMode || !liveContext) return null;
    if (liveContext.memberRole === 'manager') {
      return t('techniciansModule.live.managerReadOnlyNotice');
    }
    if (liveContext.memberRole === 'technician') {
      return t('techniciansModule.live.technicianSelfNotice');
    }
    return null;
  }, [isLiveMode, liveContext, t]);

  return (
    <div className="space-y-6">
      <TechniciansHeader
        totalCount={technicians.length}
        onAddTechnicianClick={handleOpenAddModal}
        isLiveMode={isLiveMode}
        canManageStaff={canManageStaff}
        onRefresh={isLiveMode ? () => void loadLiveStaff() : undefined}
        isRefreshing={liveLoading}
      />

      {isLiveMode && liveContext && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-info-border bg-info-bg px-4 py-2.5 text-xs text-info-text"
        >
          <span className="inline-flex items-start gap-2">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {t('techniciansModule.live.banner', {
                shopName: liveContext.shopName,
              })}
              {roleRoleNoticeText ? ` ${roleRoleNoticeText}` : ''}
            </span>
          </span>
        </div>
      )}

      {noticeText && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-success-border bg-success-bg px-4 py-3 text-xs font-medium text-success-text"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {noticeText}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label={t('techniciansModule.notices.dismiss')}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl hover:bg-white/60 focus-visible:outline-2 focus-visible:outline-primary-600"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {isLiveMode && liveError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-xs text-danger-text"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">
                {t('techniciansModule.live.errorTitle')}
              </p>
              <p className="mt-0.5">{liveError}</p>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void loadLiveStaff()}
          >
            {t('techniciansModule.live.retryButton')}
          </Button>
        </div>
      )}

      <TechnicianSummaryCards
        technicians={technicians}
        serviceJobs={serviceJobs}
      />

      <TechniciansFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedAvailability={selectedAvailability}
        onAvailabilityChange={setSelectedAvailability}
        selectedAccountStatus={selectedAccountStatus}
        onAccountStatusChange={setSelectedAccountStatus}
        selectedSpecialization={selectedSpecialization}
        onSpecializationChange={setSelectedSpecialization}
        selectedPaymentPermission={selectedPaymentPermission}
        onPaymentPermissionChange={setSelectedPaymentPermission}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={handleClearFilters}
        resultCount={filteredTechnicians.length}
        totalCount={technicians.length}
      />

      {isLiveMode && liveLoading && technicians.length === 0 ? (
        <div className="rounded-xl border border-border-default bg-surface px-5 py-10 text-center">
          <p className="text-sm font-semibold text-text-primary">
            {t('techniciansModule.live.loadingTitle')}
          </p>
          <p className="mt-1 text-xs text-text-muted">
            {t('techniciansModule.live.loadingDescription', {
              shopName: liveContext?.shopName ?? '',
            })}
          </p>
        </div>
      ) : (
        <TechnicianListSection
          technicians={filteredTechnicians}
          totalTechniciansCount={technicians.length}
          serviceJobs={serviceJobs}
          isLoading={isLiveMode && liveLoading}
          canManageStaff={canManageStaff}
          isLiveMode={isLiveMode}
          onSelectTechnician={(tech) => {
            setDrawerActionError(null);
            setSelectedTechnicianId(tech.id);
          }}
          onClearFilters={handleClearFilters}
          onAddTechnicianClick={handleOpenAddModal}
        />
      )}

      {/* Live Shop Staff Directory (Owner & Manager read visibility; Owner-only controls; Owner account protected) */}
      {isLiveMode &&
        (liveContext?.memberRole === 'owner' ||
          liveContext?.memberRole === 'manager') &&
        liveStaffMembers.length > 0 && (
          <Card className="space-y-4 p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-base font-semibold text-text-primary">
                  <Users
                    className="h-4 w-4 text-primary-600"
                    aria-hidden="true"
                  />
                  {t('techniciansModule.live.staffRoster.title', {
                    count: formatNumber(liveStaffMembers.length),
                  })}
                </h3>
                <p className="mt-0.5 text-xs text-text-secondary">
                  {t('techniciansModule.live.staffRoster.subtitle')}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {liveStaffMembers.map((member) => {
                const isOwnerRow = member.role === 'owner';
                const isSuspendedMember = member.accountStatus === 'Suspended';
                const roleLabel =
                  member.role === 'owner'
                    ? t('roles.owner')
                    : member.role === 'manager'
                      ? t('roles.manager')
                      : t('roles.technician');

                return (
                  <div
                    key={member.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-border-default bg-canvas p-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-text-primary">
                          {member.name}
                        </span>
                        <Badge
                          variant={
                            member.role === 'owner'
                              ? 'primary'
                              : member.role === 'manager'
                                ? 'info'
                                : 'neutral'
                          }
                          pill={false}
                        >
                          {roleLabel}
                        </Badge>
                        <Badge
                          variant={isSuspendedMember ? 'danger' : 'success'}
                          dot
                        >
                          {isSuspendedMember
                            ? t('common.suspended')
                            : t('common.active')}
                        </Badge>
                      </div>
                      <p className="text-xs text-text-muted tabular-nums">
                        {member.memberCode}
                        {member.phone ? (
                          <>
                            {' · '}
                            <a
                              href={toBdTelHref(member.phone)}
                              className="font-medium text-primary-600 hover:underline"
                            >
                              {formatPhone(member.phone)}
                            </a>
                          </>
                        ) : null}
                      </p>
                      <p className="text-[11px] text-text-muted tabular-nums">
                        {t('techniciansModule.live.joinedLabel')}{' '}
                        {formatDate(member.joinedAt)}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {isOwnerRow ? (
                        <Badge variant="primary" pill={false}>
                          <Shield className="h-3 w-3" aria-hidden="true" />
                          {t(
                            'techniciansModule.live.staffRoster.ownerProtectedLabel'
                          )}
                        </Badge>
                      ) : canManageStaff ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          className={
                            isSuspendedMember
                              ? undefined
                              : 'text-danger-text border-danger-border hover:bg-danger-bg'
                          }
                          leftIcon={
                            isSuspendedMember ? (
                              <UserCheck
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            ) : (
                              <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                            )
                          }
                          onClick={() => {
                            setStaffSuspendReason('');
                            setStaffSuspendError(null);
                            setStaffStatusTarget(member);
                          }}
                        >
                          {isSuspendedMember
                            ? t('techniciansModule.drawer.reactivateButton')
                            : t('techniciansModule.drawer.suspendButton')}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        )}

      {/* Owner-Only Staff Invitations Section */}
      {isLiveMode && liveContext?.memberRole === 'owner' && (
        <Card className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-base font-semibold text-text-primary">
                <Mail className="h-4 w-4 text-primary-600" aria-hidden="true" />
                {t('techniciansModule.live.invitations.title', {
                  count: formatNumber(liveInvitations.length),
                })}
              </h3>
              <p className="mt-0.5 text-xs text-text-secondary">
                {t('techniciansModule.live.invitations.subtitle')}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleOpenAddModal}
            >
              {t('techniciansModule.live.inviteButton')}
            </Button>
          </div>

          {liveInvitations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border-strong bg-canvas px-4 py-6 text-center text-xs text-text-muted">
              {t('techniciansModule.live.invitations.empty')}
            </div>
          ) : (
            <div className="space-y-2.5">
              {liveInvitations.map((inv) => {
                const statusLabel =
                  inv.effectiveStatus === 'accepted'
                    ? t('techniciansModule.live.invitations.statusAccepted')
                    : inv.effectiveStatus === 'expired'
                      ? t('techniciansModule.live.invitations.statusExpired')
                      : inv.effectiveStatus === 'cancelled'
                        ? t(
                            'techniciansModule.live.invitations.statusCancelled'
                          )
                        : t('techniciansModule.live.invitations.statusPending');
                const roleLabel =
                  inv.targetRole === 'manager'
                    ? t('roles.manager')
                    : t('roles.technician');

                return (
                  <div
                    key={inv.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-border-default bg-canvas p-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-text-primary">
                          {inv.inviteeName}
                        </span>
                        <Badge
                          variant={INVITE_STATUS_BADGE[inv.effectiveStatus]}
                          dot
                        >
                          {statusLabel}
                        </Badge>
                        <Badge variant="neutral" pill={false}>
                          {roleLabel}
                        </Badge>
                        {inv.canCollectPayment && (
                          <Badge variant="success" pill={false}>
                            {t(
                              'techniciansModule.live.invitations.paymentAllowedTag'
                            )}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-text-secondary tabular-nums">
                        {formatPhone(inv.mobileNumber)} ·{' '}
                        {t('techniciansModule.live.invitations.expiresPrefix')}{' '}
                        {formatDate(inv.expiresAt)}
                      </p>
                      {inv.effectiveStatus === 'pending' && (
                        <p className="truncate text-[11px] text-text-muted">
                          {t(
                            'techniciansModule.live.invitations.acceptLinkHint'
                          )}{' '}
                          <code className="rounded bg-surface px-1.5 py-0.5 text-[11px] text-text-primary">
                            {inv.acceptInvitePath}
                          </code>
                        </p>
                      )}
                    </div>

                    {inv.effectiveStatus === 'pending' && (
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          leftIcon={
                            copiedInviteId === inv.id ? (
                              <Check
                                className="h-3.5 w-3.5 text-success-text"
                                aria-hidden="true"
                              />
                            ) : (
                              <Copy
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            )
                          }
                          onClick={() => void handleCopyInviteLink(inv)}
                        >
                          {copiedInviteId === inv.id
                            ? t('techniciansModule.live.invitations.copiedLink')
                            : t(
                                'techniciansModule.live.invitations.copyLinkButton'
                              )}
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={cancellingInviteId === inv.id}
                          className="text-danger-text border-danger-border hover:bg-danger-bg"
                          onClick={() => void handleCancelInvitation(inv)}
                        >
                          {cancellingInviteId === inv.id
                            ? t('techniciansModule.live.cancellingInvite')
                            : t(
                                'techniciansModule.live.invitations.cancelInviteButton'
                              )}
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      <TechnicianDetailsDrawer
        technician={selectedTechnician}
        serviceJobs={serviceJobs}
        customerMap={customerMap}
        isLiveMode={isLiveMode}
        memberRole={liveContext?.memberRole}
        actionInFlight={drawerActionInFlight}
        actionError={drawerActionError}
        onDismissActionError={() => setDrawerActionError(null)}
        onClose={() => {
          setDrawerActionError(null);
          setSelectedTechnicianId(null);
        }}
        onEditTechnician={handleOpenEditModal}
        onToggleAccountStatus={handleToggleAccountStatus}
        onTogglePaymentPermission={handleTogglePaymentPermission}
        onNavigateToJob={(jobId) => onNavigateToJob?.(jobId)}
      />

      <TechnicianFormModal
        open={formModalOpen}
        onClose={() => {
          setFormModalOpen(false);
          setEditingTechnician(null);
        }}
        existingTechnicians={technicians}
        editingTechnician={editingTechnician}
        isLiveMode={isLiveMode}
        onSubmitTechnician={handleSubmitTechnician}
        onSubmitLiveInvite={handleSubmitLiveInvite}
      />

      {/* Staff Directory Suspend / Reactivate Modal (Live Mode) */}
      <Modal
        open={Boolean(staffStatusTarget)}
        onClose={() => {
          if (!staffActionBusy) setStaffStatusTarget(null);
        }}
        title={
          staffStatusTarget?.accountStatus === 'Suspended'
            ? t('techniciansModule.drawer.confirmModal.reactivateTitle')
            : t('techniciansModule.drawer.confirmModal.suspendTitle')
        }
        description={
          staffStatusTarget
            ? `${staffStatusTarget.name} (${staffStatusTarget.memberCode})`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={staffActionBusy}
              onClick={() => setStaffStatusTarget(null)}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant={
                staffStatusTarget?.accountStatus === 'Suspended'
                  ? 'primary'
                  : 'danger'
              }
              disabled={staffActionBusy}
              onClick={() => void handleConfirmStaffDirectoryStatus()}
            >
              {staffActionBusy
                ? staffStatusTarget?.accountStatus === 'Suspended'
                  ? t('techniciansModule.live.reactivating')
                  : t('techniciansModule.live.suspending')
                : staffStatusTarget?.accountStatus === 'Suspended'
                  ? t(
                      'techniciansModule.drawer.confirmModal.confirmReactivateButton'
                    )
                  : t(
                      'techniciansModule.drawer.confirmModal.confirmSuspendButton'
                    )}
            </Button>
          </>
        }
      >
        <ModalBody className="space-y-4">
          <p className="text-sm leading-6 text-text-secondary">
            {staffStatusTarget?.accountStatus === 'Suspended'
              ? t('techniciansModule.drawer.confirmModal.reactivateMessage')
              : t('techniciansModule.drawer.confirmModal.suspendMessage')}
          </p>

          {staffStatusTarget?.accountStatus === 'Active' && (
            <Input
              label={t('techniciansModule.live.suspendReasonLabel')}
              placeholder={t('techniciansModule.live.suspendReasonPlaceholder')}
              required
              value={staffSuspendReason}
              onChange={(event) => {
                setStaffSuspendReason(event.target.value);
                if (staffSuspendError) setStaffSuspendError(null);
              }}
              error={staffSuspendError ?? undefined}
            />
          )}
        </ModalBody>
      </Modal>
    </div>
  );
}
