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
  Building2,
  CheckCircle2,
  Copy,
  Globe,
  RotateCcw,
  Settings as SettingsIcon,
  Shield,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import {
  SUPPORTED_LOCALES,
  useTranslation,
  type SupportedLocale,
  type TranslationKey,
} from '../../i18n';
import type { DbMemberRole } from '../../types/database.types';
import { Badge, Button, Card } from '../../components/ui';
import { cn } from '../../utils/cn';
import { normalizeBdPhone } from '../customers';
import type { TechnicianRecord } from '../technicians';
import {
  cancelShopStaffInvitation,
  fetchShopStaffInvitations,
  fetchShopStaffMembers,
  inviteShopStaff,
  reactivateShopStaff,
  resolveTechniciansErrorMessage,
  setTechnicianPaymentPermission,
  suspendShopStaff,
  type LiveShopStaffMember,
  type LiveStaffInvitation,
} from '../technicians/services/techniciansApi';
import { BusinessProfileSection } from './components/BusinessProfileSection';
import { RolesAndPermissionsSection } from './components/RolesAndPermissionsSection';
import {
  StaffUserFormModal,
  type LiveStaffInvitePayload,
} from './components/StaffUserFormModal';
import { SupportAndPreferencesSection } from './components/SupportAndPreferencesSection';
import { UserDetailsDrawer } from './components/UserDetailsDrawer';
import {
  UserManagementSection,
  type UserRoleFilter,
  type UserStatusFilter,
} from './components/UserManagementSection';
import {
  fetchLiveOrganizationProfile,
  fetchLiveSupportSessions,
  resolveSettingsErrorMessage,
  revokeSupportAccessSession,
  reviewSupportAccessSession,
  updateLiveOrganizationProfile,
  type LiveOrganizationProfile,
  type LiveSupportSession,
} from './services/settingsApi';
import type {
  BusinessProfileData,
  SettingsTabId,
  ShopStaffMember,
  StaffFormValues,
  SupportAccessRequest,
  SupportAccessStatus,
} from './types/settings.types';

export interface SettingsLiveContext {
  organizationId: string;
  shopName: string;
  memberRole: DbMemberRole;
  memberId?: string;
}

export interface SettingsRepositoryAdapter {
  fetchLiveOrganizationProfile: typeof fetchLiveOrganizationProfile;
  updateLiveOrganizationProfile: typeof updateLiveOrganizationProfile;
  fetchLiveSupportSessions: typeof fetchLiveSupportSessions;
  reviewSupportAccessSession: typeof reviewSupportAccessSession;
  revokeSupportAccessSession: typeof revokeSupportAccessSession;
  fetchShopStaffMembers: typeof fetchShopStaffMembers;
  fetchShopStaffInvitations: typeof fetchShopStaffInvitations;
  inviteShopStaff: typeof inviteShopStaff;
  cancelShopStaffInvitation: typeof cancelShopStaffInvitation;
  suspendShopStaff: typeof suspendShopStaff;
  reactivateShopStaff: typeof reactivateShopStaff;
  setTechnicianPaymentPermission: typeof setTechnicianPaymentPermission;
}

const DEFAULT_SETTINGS_REPOSITORY: SettingsRepositoryAdapter = {
  fetchLiveOrganizationProfile,
  updateLiveOrganizationProfile,
  fetchLiveSupportSessions,
  reviewSupportAccessSession,
  revokeSupportAccessSession,
  fetchShopStaffMembers,
  fetchShopStaffInvitations,
  inviteShopStaff,
  cancelShopStaffInvitation,
  suspendShopStaff,
  reactivateShopStaff,
  setTechnicianPaymentPermission,
};

export interface SettingsPageProps {
  businessProfile: BusinessProfileData;
  onUpdateBusinessProfile: (updated: BusinessProfileData) => void;
  managementUsers: ShopStaffMember[];
  onManagementUsersChange: Dispatch<SetStateAction<ShopStaffMember[]>>;
  technicians: TechnicianRecord[];
  onTechniciansChange: Dispatch<SetStateAction<TechnicianRecord[]>>;
  supportRequest: SupportAccessRequest;
  onUpdateSupportStatus: (nextStatus: SupportAccessStatus) => void;
  liveContext?: SettingsLiveContext | null;
  onBusinessProfileUpdatedLive?: () => Promise<void>;
  onRefreshRelated?: () => Promise<void>;
  repository?: SettingsRepositoryAdapter;
}

const SETTINGS_TABS: {
  id: SettingsTabId;
  labelKey: TranslationKey;
  descriptionKey: TranslationKey;
  icon: typeof Building2;
}[] = [
  {
    id: 'business',
    labelKey: 'settings.tabs.business.label',
    descriptionKey: 'settings.tabs.business.description',
    icon: Building2,
  },
  {
    id: 'users',
    labelKey: 'settings.tabs.users.label',
    descriptionKey: 'settings.tabs.users.description',
    icon: Users,
  },
  {
    id: 'roles',
    labelKey: 'settings.tabs.roles.label',
    descriptionKey: 'settings.tabs.roles.description',
    icon: ShieldCheck,
  },
  {
    id: 'support-preferences',
    labelKey: 'settings.tabs.supportPreferences.label',
    descriptionKey: 'settings.tabs.supportPreferences.description',
    icon: Shield,
  },
];

type SettingsNotice =
  | { kind: 'businessSaved'; name: string }
  | { kind: 'staffUpdated'; name: string }
  | { kind: 'techAdded'; name: string; code: string }
  | { kind: 'managerAdded'; name: string; code: string }
  | { kind: 'userSuspended'; name: string }
  | { kind: 'userReactivated'; name: string }
  | { kind: 'paymentEnabled'; name: string }
  | { kind: 'paymentRestricted'; name: string }
  | { kind: 'supportActive' }
  | { kind: 'supportRevoked' }
  | { kind: 'supportRejected' }
  | { kind: 'staffInvited'; name: string; invitePath: string; mobile: string }
  | { kind: 'inviteCancelled' }
  | { kind: 'languageSaved' };

function mapLiveMemberToShopStaff(
  member: LiveShopStaffMember
): ShopStaffMember {
  return {
    id: member.id,
    userCode: member.memberCode,
    name: member.name,
    phone: member.phone,
    role:
      member.role === 'owner'
        ? 'Owner'
        : member.role === 'manager'
          ? 'Manager'
          : 'Technician',
    status: member.accountStatus,
    area: '',
    specializations:
      member.role === 'technician' ? member.specializations : undefined,
    canCollectPayment:
      member.role === 'technician' ? member.canCollectPayment : undefined,
    joinedLabel: member.joinedAt,
    notes: member.statusReason,
  };
}

export function SettingsPage({
  businessProfile,
  onUpdateBusinessProfile,
  managementUsers,
  onManagementUsersChange,
  technicians,
  onTechniciansChange,
  supportRequest,
  onUpdateSupportStatus,
  liveContext = null,
  onBusinessProfileUpdatedLive,
  onRefreshRelated,
  repository = DEFAULT_SETTINGS_REPOSITORY,
}: SettingsPageProps) {
  const { locale, setLocale, t } = useTranslation();
  const isLiveMode = Boolean(liveContext);
  const memberRole = liveContext?.memberRole;
  const isOwnerLive = !isLiveMode || memberRole === 'owner';
  const isTechLive = isLiveMode && memberRole === 'technician';

  const [activeTab, setActiveTab] = useState<SettingsTabId>('business');
  const [notice, setNotice] = useState<SettingsNotice | null>(null);

  // Live state (completely isolated from Demo fixtures)
  const [liveProfile, setLiveProfile] =
    useState<LiveOrganizationProfile | null>(null);
  const [liveStaff, setLiveStaff] = useState<LiveShopStaffMember[]>([]);
  const [liveInvitations, setLiveInvitations] = useState<LiveStaffInvitation[]>(
    []
  );
  const [liveSupportSessions, setLiveSupportSessions] = useState<
    LiveSupportSession[]
  >([]);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [savingBusiness, setSavingBusiness] = useState(false);
  const [businessError, setBusinessError] = useState<string | null>(null);
  const [staffActionLoading, setStaffActionLoading] = useState(false);
  const [staffActionError, setStaffActionError] = useState<string | null>(null);
  const [inviteSaving, setInviteSaving] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [busyInvitationId, setBusyInvitationId] = useState<string | null>(null);
  const [supportSaving, setSupportSaving] = useState(false);
  const [supportError, setSupportError] = useState<string | null>(null);
  const fetchSeqRef = useRef(0);
  const tRef = useRef(t);
  tRef.current = t;

  // User Management filter & modal state
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRoleFilter>('All');
  const [statusFilter, setStatusFilter] = useState<UserStatusFilter>('All');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [staffFormOpen, setStaffFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ShopStaffMember | null>(null);

  const liveOrgId = liveContext?.organizationId ?? null;
  const liveRole = liveContext?.memberRole;

  const loadLiveSettings = useCallback(async () => {
    if (!isLiveMode || !liveOrgId || !liveRole) return;
    const seq = ++fetchSeqRef.current;
    setLiveLoading(true);
    setLiveError(null);
    try {
      const [profileData, staffData, inviteData, supportData] =
        await Promise.all([
          repository.fetchLiveOrganizationProfile(liveOrgId),
          repository.fetchShopStaffMembers(liveOrgId),
          liveRole === 'owner'
            ? repository.fetchShopStaffInvitations(liveOrgId)
            : Promise.resolve([]),
          repository.fetchLiveSupportSessions(liveOrgId, { memberRole: liveRole }),
        ]);
      if (seq !== fetchSeqRef.current) return;
      setLiveProfile(profileData);
      setLiveStaff(staffData);
      setLiveInvitations(inviteData);
      setLiveSupportSessions(supportData);
    } catch (err) {
      if (seq !== fetchSeqRef.current) return;
      setLiveProfile(null);
      setLiveStaff([]);
      setLiveInvitations([]);
      setLiveSupportSessions([]);
      setLiveError(resolveSettingsErrorMessage(err, tRef.current));
    } finally {
      if (seq === fetchSeqRef.current) {
        setLiveLoading(false);
      }
    }
  }, [isLiveMode, liveOrgId, liveRole, repository]);

  useEffect(() => {
    if (!isLiveMode || !liveContext?.organizationId) {
      setLiveProfile(null);
      setLiveStaff([]);
      setLiveInvitations([]);
      setLiveSupportSessions([]);
      setLiveLoading(false);
      setLiveError(null);
      return;
    }
    void loadLiveSettings();
  }, [isLiveMode, liveContext?.organizationId, loadLiveSettings]);

  const effectiveBusinessProfile = useMemo<BusinessProfileData>(() => {
    if (!isLiveMode) return businessProfile;
    if (!liveProfile) {
      return {
        shopName: liveContext?.shopName ?? '',
        cityLabel: '',
        phone: '',
        email: '',
        area: '',
        address: '',
        summaryNote: '',
        subscriptionPlan: 'trial',
        shopStatus: 'Active',
      };
    }
    return {
      shopName: liveProfile.shopName,
      cityLabel: liveProfile.area,
      phone: liveProfile.phone,
      email: liveProfile.email,
      area: liveProfile.area,
      address: liveProfile.address,
      summaryNote: liveProfile.invoiceFooterNote,
      subscriptionPlan: liveProfile.subscriptionPlan,
      shopStatus: liveProfile.shopStatus,
    };
  }, [businessProfile, isLiveMode, liveContext?.shopName, liveProfile]);

  // Merge Owner/Managers with shared Technicians in Demo, or use liveStaff from techniciansApi in Live
  const allShopUsers = useMemo<ShopStaffMember[]>(() => {
    if (isLiveMode) {
      return liveStaff.map(mapLiveMemberToShopStaff);
    }

    const techUsers: ShopStaffMember[] = technicians.map((tech) => ({
      id: tech.id,
      userCode: tech.technicianCode,
      name: tech.name,
      phone: tech.phone,
      role: 'Technician',
      status: tech.accountStatus,
      area: tech.currentArea,
      specializations: tech.specializations,
      availability: tech.availability,
      canCollectPayment: tech.canCollectPayment,
      joinedLabel: 'Technician Roster',
      notes: tech.notes,
    }));

    return [...managementUsers, ...techUsers];
  }, [isLiveMode, liveStaff, managementUsers, technicians]);

  const filteredUsers = useMemo(() => {
    const trimmed = userSearch.trim().toLowerCase();
    const compactPhone = normalizeBdPhone(trimmed);

    return allShopUsers.filter((user) => {
      if (roleFilter !== 'All' && user.role !== roleFilter) return false;
      if (statusFilter !== 'All' && user.status !== statusFilter) return false;
      if (!trimmed) return true;

      const matchesName = user.name.toLowerCase().includes(trimmed);
      const matchesCode =
        user.userCode.toLowerCase().includes(trimmed) ||
        user.id.toLowerCase().includes(trimmed);
      const matchesArea = user.area.toLowerCase().includes(trimmed);
      const matchesPhone =
        compactPhone.length > 0 &&
        normalizeBdPhone(user.phone).includes(compactPhone);

      return matchesName || matchesCode || matchesArea || matchesPhone;
    });
  }, [allShopUsers, userSearch, roleFilter, statusFilter]);

  const selectedUser = useMemo(
    () => allShopUsers.find((u) => u.id === selectedUserId) ?? null,
    [allShopUsers, selectedUserId]
  );

  const hasUserFilters =
    userSearch.trim().length > 0 ||
    roleFilter !== 'All' ||
    statusFilter !== 'All';

  const handleClearUserFilters = () => {
    setUserSearch('');
    setRoleFilter('All');
    setStatusFilter('All');
  };

  const handleSaveBusinessProfile = async (updated: BusinessProfileData) => {
    if (!isLiveMode || !liveContext) {
      onUpdateBusinessProfile(updated);
      setNotice({ kind: 'businessSaved', name: updated.shopName });
      return;
    }

    setSavingBusiness(true);
    setBusinessError(null);
    try {
      await repository.updateLiveOrganizationProfile(
        liveContext.organizationId,
        {
          shopName: updated.shopName,
          phone: updated.phone,
          email: updated.email,
          logoUrl: liveProfile?.logoUrl ?? null,
          area: updated.area,
          address: updated.address,
          invoiceFooterNote: updated.summaryNote,
        }
      );
      await loadLiveSettings();
      await onBusinessProfileUpdatedLive?.();
      setNotice({ kind: 'businessSaved', name: updated.shopName });
    } catch (err) {
      setBusinessError(resolveSettingsErrorMessage(err, t));
    } finally {
      setSavingBusiness(false);
    }
  };

  const handleSubmitStaff = (
    values: StaffFormValues,
    existing?: ShopStaffMember | null
  ) => {
    if (isLiveMode) return;

    if (existing) {
      if (existing.role === 'Technician') {
        onTechniciansChange((prev) =>
          prev.map((tech) =>
            tech.id === existing.id
              ? {
                  ...tech,
                  name: values.name,
                  phone: values.phone,
                  currentArea: values.area,
                  specializations: values.specializations,
                  canCollectPayment: values.canCollectPayment,
                  notes: values.notes || undefined,
                }
              : tech
          )
        );
      } else {
        onManagementUsersChange((prev) =>
          prev.map((u) =>
            u.id === existing.id
              ? {
                  ...u,
                  name: values.name,
                  phone: values.phone,
                  area: values.area,
                  notes: values.notes || undefined,
                }
              : u
          )
        );
      }

      setNotice({ kind: 'staffUpdated', name: values.name });
      return;
    }

    if (values.role === 'Technician') {
      const nextNum = 101 + technicians.length;
      const newTech: TechnicianRecord = {
        id: `tech-${technicians.length + 1}-${Date.now()}`,
        technicianCode: `TECH-${nextNum}`,
        name: values.name,
        phone: values.phone,
        specializations: values.specializations,
        activeJobsCount: 0,
        completedThisMonth: 0,
        availability: 'Available',
        currentArea: values.area,
        accountStatus: 'Active',
        canCollectPayment: values.canCollectPayment,
        notes: values.notes || undefined,
      };
      onTechniciansChange((prev) => [newTech, ...prev]);
      setNotice({
        kind: 'techAdded',
        name: newTech.name,
        code: newTech.technicianCode,
      });
      return;
    }

    const nextUserNum = managementUsers.length + 1;
    const newManager: ShopStaffMember = {
      id: `user-mgr-${Date.now()}`,
      userCode: `USR-${String(nextUserNum).padStart(3, '0')}`,
      name: values.name,
      phone: values.phone,
      role: 'Manager',
      status: 'Active',
      area: values.area,
      joinedLabel: '24 Dec 2026',
      notes: values.notes || undefined,
    };
    onManagementUsersChange((prev) => [...prev, newManager]);
    setNotice({
      kind: 'managerAdded',
      name: newManager.name,
      code: newManager.userCode,
    });
  };

  const handleSubmitLiveInvite = async (payload: LiveStaffInvitePayload) => {
    if (!isLiveMode || !liveContext) return;
    setInviteSaving(true);
    setInviteError(null);
    try {
      const result = await repository.inviteShopStaff(
        liveContext.organizationId,
        {
          name: payload.inviteeName,
          mobileNumber: payload.mobileNumber,
          targetRole: payload.targetRole,
          canCollectPayment: payload.canCollectPayment,
          specializations: payload.specializations,
        }
      );
      await loadLiveSettings();
      await onRefreshRelated?.();
      setNotice({
        kind: 'staffInvited',
        name: payload.inviteeName,
        invitePath: result.acceptInvitePath,
        mobile: result.normalizedMobile,
      });
    } catch (err) {
      setInviteError(resolveTechniciansErrorMessage(err, t));
      throw err;
    } finally {
      setInviteSaving(false);
    }
  };

  const handleCancelLiveInvitation = async (invitationId: string) => {
    if (!isLiveMode || !liveContext) return;
    setBusyInvitationId(invitationId);
    setStaffActionError(null);
    try {
      await repository.cancelShopStaffInvitation(
        liveContext.organizationId,
        invitationId
      );
      await loadLiveSettings();
      await onRefreshRelated?.();
      setNotice({ kind: 'inviteCancelled' });
    } catch (err) {
      setStaffActionError(resolveTechniciansErrorMessage(err, t));
    } finally {
      setBusyInvitationId(null);
    }
  };

  const handleToggleUserStatus = async (target: ShopStaffMember) => {
    if (target.role === 'Owner') return;

    if (isLiveMode && liveContext) {
      const willSuspend = target.status === 'Active';
      setStaffActionLoading(true);
      setStaffActionError(null);
      try {
        if (willSuspend) {
          await repository.suspendShopStaff(
            liveContext.organizationId,
            target.id,
            'Suspended from shop settings'
          );
        } else {
          await repository.reactivateShopStaff(
            liveContext.organizationId,
            target.id
          );
        }
        await loadLiveSettings();
        await onRefreshRelated?.();
        setNotice({
          kind: willSuspend ? 'userSuspended' : 'userReactivated',
          name: target.name,
        });
      } catch (err) {
        setStaffActionError(resolveTechniciansErrorMessage(err, t));
      } finally {
        setStaffActionLoading(false);
      }
      return;
    }

    const nextStatus = target.status === 'Active' ? 'Suspended' : 'Active';

    if (target.role === 'Technician') {
      onTechniciansChange((prev) =>
        prev.map((tech) =>
          tech.id === target.id ? { ...tech, accountStatus: nextStatus } : tech
        )
      );
    } else {
      onManagementUsersChange((prev) =>
        prev.map((u) =>
          u.id === target.id ? { ...u, status: nextStatus } : u
        )
      );
    }

    setNotice({
      kind: nextStatus === 'Suspended' ? 'userSuspended' : 'userReactivated',
      name: target.name,
    });
  };

  const handleToggleTechPaymentPermission = async (techId: string) => {
    if (isLiveMode && liveContext) {
      const target = liveStaff.find((s) => s.id === techId);
      if (!target) return;
      const nextAllowed = !target.canCollectPayment;
      setStaffActionLoading(true);
      setStaffActionError(null);
      try {
        await repository.setTechnicianPaymentPermission(
          liveContext.organizationId,
          techId,
          nextAllowed,
          nextAllowed
            ? 'Payment collection permitted by Shop Owner'
            : 'Payment collection restricted by Shop Owner'
        );
        await loadLiveSettings();
        await onRefreshRelated?.();
        setNotice({
          kind: nextAllowed ? 'paymentEnabled' : 'paymentRestricted',
          name: target.name,
        });
      } catch (err) {
        setStaffActionError(resolveTechniciansErrorMessage(err, t));
      } finally {
        setStaffActionLoading(false);
      }
      return;
    }

    const target = technicians.find((t) => t.id === techId);
    if (!target) return;
    const nextAllowed = !target.canCollectPayment;
    onTechniciansChange((prev) =>
      prev.map((t) =>
        t.id === techId ? { ...t, canCollectPayment: nextAllowed } : t
      )
    );
    setNotice({
      kind: nextAllowed ? 'paymentEnabled' : 'paymentRestricted',
      name: target.name,
    });
  };

  const handleUpdateSupport = (nextStatus: SupportAccessStatus) => {
    onUpdateSupportStatus(nextStatus);
    setNotice({
      kind:
        nextStatus === 'Active'
          ? 'supportActive'
          : nextStatus === 'Revoked'
            ? 'supportRevoked'
            : 'supportRejected',
    });
  };

  const handleReviewLiveSupport = async (
    sessionId: string,
    approve: boolean
  ) => {
    if (!isLiveMode || !liveContext) return;
    setSupportSaving(true);
    setSupportError(null);
    try {
      await repository.reviewSupportAccessSession(
        liveContext.organizationId,
        sessionId,
        { approve, durationMinutes: 60 }
      );
      await loadLiveSettings();
      setNotice({ kind: approve ? 'supportActive' : 'supportRejected' });
    } catch (err) {
      setSupportError(resolveSettingsErrorMessage(err, t));
      throw err;
    } finally {
      setSupportSaving(false);
    }
  };

  const handleRevokeLiveSupport = async (sessionId: string) => {
    if (!isLiveMode || !liveContext) return;
    setSupportSaving(true);
    setSupportError(null);
    try {
      await repository.revokeSupportAccessSession(
        liveContext.organizationId,
        sessionId,
        'Revoked by Shop Owner from Settings'
      );
      await loadLiveSettings();
      setNotice({ kind: 'supportRevoked' });
    } catch (err) {
      setSupportError(resolveSettingsErrorMessage(err, t));
      throw err;
    } finally {
      setSupportSaving(false);
    }
  };

  const handleQuickLocaleSwitch = (nextLocale: SupportedLocale) => {
    if (nextLocale === locale) return;
    setLocale(nextLocale);
    setNotice({ kind: 'languageSaved' });
  };

  const noticeText = useMemo(() => {
    if (!notice) return null;
    if (isLiveMode) {
      switch (notice.kind) {
        case 'businessSaved':
          return t('settingsModule.live.notices.businessSaved', {
            name: notice.name,
          });
        case 'staffInvited':
          return t('settingsModule.live.notices.staffInvited', {
            name: notice.name,
          });
        case 'inviteCancelled':
          return t('settingsModule.live.notices.inviteCancelled');
        case 'userSuspended':
          return t('settingsModule.live.notices.staffSuspended', {
            name: notice.name,
          });
        case 'userReactivated':
          return t('settingsModule.live.notices.staffReactivated', {
            name: notice.name,
          });
        case 'paymentEnabled':
          return t('settingsModule.live.notices.paymentEnabled', {
            name: notice.name,
          });
        case 'paymentRestricted':
          return t('settingsModule.live.notices.paymentRestricted', {
            name: notice.name,
          });
        case 'supportActive':
          return t('settingsModule.live.notices.supportApproved');
        case 'supportRevoked':
          return t('settingsModule.live.notices.supportRevoked');
        case 'supportRejected':
          return t('settingsModule.live.notices.supportRejected');
        case 'languageSaved':
          return t('settings.languageCard.savedNotice', {
            language:
              locale === 'bn'
                ? t('settings.languageCard.options.bn.nativeLabel')
                : t('settings.languageCard.options.en.nativeLabel'),
          });
      }
    }

    switch (notice.kind) {
      case 'businessSaved':
        return t('settingsModule.notices.businessSaved', {
          name: notice.name,
        });
      case 'staffUpdated':
        return t('settingsModule.notices.staffUpdated', {
          name: notice.name,
        });
      case 'techAdded':
        return t('settingsModule.notices.techAdded', {
          name: notice.name,
          code: notice.code,
        });
      case 'managerAdded':
        return t('settingsModule.notices.managerAdded', {
          name: notice.name,
          code: notice.code,
        });
      case 'userSuspended':
        return t('settingsModule.notices.userSuspended', {
          name: notice.name,
        });
      case 'userReactivated':
        return t('settingsModule.notices.userReactivated', {
          name: notice.name,
        });
      case 'paymentEnabled':
        return t('settingsModule.notices.paymentEnabled', {
          name: notice.name,
        });
      case 'paymentRestricted':
        return t('settingsModule.notices.paymentRestricted', {
          name: notice.name,
        });
      case 'supportActive':
        return t('settingsModule.notices.supportActive');
      case 'supportRevoked':
        return t('settingsModule.notices.supportRevoked');
      case 'supportRejected':
        return t('settingsModule.notices.supportRejected');
      case 'languageSaved':
        return t('settings.languageCard.savedNotice', {
          language:
            locale === 'bn'
              ? t('settings.languageCard.options.bn.nativeLabel')
              : t('settings.languageCard.options.en.nativeLabel'),
        });
    }
  }, [isLiveMode, locale, notice, t]);

  const roleHeaderBadge = isLiveMode
    ? memberRole === 'owner'
      ? t('roles.owner')
      : memberRole === 'manager'
        ? t('roles.manager')
        : t('roles.technician')
    : t('settings.ownerViewBadge');

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold leading-8 tracking-tight text-text-primary">
              {t('settings.title')}
            </h1>
            <Badge variant="neutral">
              <SettingsIcon className="h-3 w-3" aria-hidden="true" />
              {roleHeaderBadge}
            </Badge>
            <Badge variant={isLiveMode ? 'success' : 'info'} dot>
              {isLiveMode
                ? t('settingsModule.live.syncedBadge')
                : t('app.demoDataBadge')}
            </Badge>
          </div>
          <p className="text-sm leading-5 text-text-secondary">
            {t('settings.subtitle')}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {isLiveMode && (
            <Button
              variant="secondary"
              size="sm"
              disabled={liveLoading}
              leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => void loadLiveSettings()}
            >
              {liveLoading
                ? t('settingsModule.live.refreshing')
                : t('settingsModule.live.refreshButton')}
            </Button>
          )}

          {/* Quick Language Selector directly in Settings header (browser-local) */}
          <div
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border-default bg-surface p-1 shadow-xs"
            role="group"
            aria-label={t('settings.languageCard.selectorLabel')}
          >
            <span className="inline-flex items-center gap-1.5 pl-2 pr-1 text-xs font-medium text-text-muted">
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t('common.language')}:</span>
            </span>
            {SUPPORTED_LOCALES.map((optionLocale) => {
              const isSelected = locale === optionLocale;
              return (
                <button
                  key={optionLocale}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleQuickLocaleSwitch(optionLocale)}
                  className={cn(
                    'rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors duration-150',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600',
                    isSelected
                      ? 'bg-primary-600 text-white'
                      : 'text-text-secondary hover:bg-canvas hover:text-text-primary'
                  )}
                >
                  {optionLocale === 'bn'
                    ? t('common.bengali')
                    : t('common.english')}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {isLiveMode && liveError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-xs text-danger-text"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                {t('settingsModule.live.errorTitle')}
              </p>
              <p className="mt-0.5">{liveError}</p>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void loadLiveSettings()}
          >
            {t('settingsModule.live.retryButton')}
          </Button>
        </div>
      )}

      {noticeText && (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-xl border border-success-border bg-success-bg px-4 py-3 text-xs font-medium text-success-text"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              {noticeText}
            </span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label={t('common.dismiss')}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl hover:bg-white/60 focus-visible:outline-2 focus-visible:outline-primary-600"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          {notice?.kind === 'staffInvited' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/75 px-3 py-2 text-text-primary">
              <span className="font-mono text-[11px] break-all">
                {t('settingsModule.live.inviteLinkReady', {
                  mobile: notice.mobile,
                })}{' '}
                {typeof window !== 'undefined'
                  ? `${window.location.origin}${notice.invitePath}`
                  : notice.invitePath}
              </span>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Copy className="h-3 w-3" aria-hidden="true" />}
                onClick={() => {
                  const full =
                    typeof window !== 'undefined'
                      ? `${window.location.origin}${notice.invitePath}`
                      : notice.invitePath;
                  if (typeof navigator !== 'undefined' && navigator.clipboard) {
                    void navigator.clipboard.writeText(full);
                  }
                }}
              >
                {t('techniciansModule.live.copyLinkButton')}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Settings Navigation Layout (Left Tabs on Desktop, Horizontal Pills on Mobile/Tablet) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <nav
          aria-label={t('settings.tabsAriaLabel')}
          className="lg:col-span-3"
        >
          <Card className="p-2">
            <div
              role="tablist"
              aria-label={t('settings.tabsAriaLabel')}
              className="flex gap-1 overflow-x-auto lg:flex-col"
            >
              {SETTINGS_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      'flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors duration-150',
                      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600',
                      isActive
                        ? 'bg-primary-50 text-primary-800'
                        : 'text-text-secondary hover:bg-canvas hover:text-text-primary'
                    )}
                  >
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0 stroke-[1.75]',
                        isActive ? 'text-primary-600' : 'text-text-muted'
                      )}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium leading-5 whitespace-nowrap">
                        {t(tab.labelKey)}
                      </p>
                      <p className="hidden text-[11px] text-text-muted lg:block">
                        {t(tab.descriptionKey)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>
        </nav>

        <div className="lg:col-span-9 min-w-0">
          {isLiveMode && liveLoading && !liveProfile ? (
            <Card className="space-y-3 p-6" aria-busy="true">
              <p className="text-sm font-semibold text-text-primary">
                {t('settingsModule.live.loadingTitle')}
              </p>
              <p className="text-xs text-text-muted">
                {t('settingsModule.live.loadingDescription', {
                  shopName: liveContext?.shopName ?? '',
                })}
              </p>
              <div className="h-10 w-full animate-pulse rounded-lg bg-subtle" />
              <div className="h-10 w-full animate-pulse rounded-lg bg-subtle" />
            </Card>
          ) : (
            <>
              {activeTab === 'business' && (
                <BusinessProfileSection
                  profile={effectiveBusinessProfile}
                  onSaveProfile={handleSaveBusinessProfile}
                  isLiveMode={isLiveMode}
                  canEdit={isOwnerLive}
                  isSaving={savingBusiness}
                  saveError={businessError}
                  subscriptionStatus={liveProfile?.subscriptionStatus}
                />
              )}

              {activeTab === 'users' && (
                <UserManagementSection
                  allUsers={allShopUsers}
                  filteredUsers={filteredUsers}
                  searchQuery={userSearch}
                  onSearchChange={setUserSearch}
                  selectedRole={roleFilter}
                  onRoleChange={setRoleFilter}
                  selectedStatus={statusFilter}
                  onStatusChange={setStatusFilter}
                  hasActiveFilters={hasUserFilters}
                  onClearFilters={handleClearUserFilters}
                  onSelectUser={(user) => {
                    setStaffActionError(null);
                    setSelectedUserId(user.id);
                  }}
                  onAddUserClick={() => {
                    setEditingUser(null);
                    setInviteError(null);
                    setStaffFormOpen(true);
                  }}
                  isLiveMode={isLiveMode}
                  canManageStaff={isOwnerLive}
                  isTechnicianView={isTechLive}
                  liveInvitations={liveInvitations}
                  onCancelInvitation={handleCancelLiveInvitation}
                  busyInvitationId={busyInvitationId}
                />
              )}

              {activeTab === 'roles' && (
                <RolesAndPermissionsSection
                  isLiveMode={isLiveMode}
                  memberRole={memberRole}
                />
              )}

              {activeTab === 'support-preferences' && (
                <SupportAndPreferencesSection
                  supportRequest={supportRequest}
                  onUpdateSupportStatus={handleUpdateSupport}
                  shopName={effectiveBusinessProfile.shopName}
                  onLanguageChanged={() => setNotice({ kind: 'languageSaved' })}
                  isLiveMode={isLiveMode}
                  memberRole={memberRole}
                  liveSessions={liveSupportSessions}
                  onReviewLiveSupport={handleReviewLiveSupport}
                  onRevokeLiveSupport={handleRevokeLiveSupport}
                  supportActionInFlight={supportSaving}
                  supportError={supportError}
                />
              )}
            </>
          )}
        </div>
      </div>

      <UserDetailsDrawer
        user={selectedUser}
        onClose={() => {
          setStaffActionError(null);
          setSelectedUserId(null);
        }}
        onEditUser={(user) => {
          setSelectedUserId(null);
          setEditingUser(user);
          setStaffFormOpen(true);
        }}
        onToggleUserStatus={handleToggleUserStatus}
        onToggleTechPaymentPermission={handleToggleTechPaymentPermission}
        isLiveMode={isLiveMode}
        canManageStaff={isOwnerLive}
        canManageTechPayment={isOwnerLive}
        actionInFlight={staffActionLoading}
        actionError={staffActionError}
      />

      <StaffUserFormModal
        open={staffFormOpen}
        onClose={() => {
          setInviteError(null);
          setStaffFormOpen(false);
          setEditingUser(null);
        }}
        existingUsers={allShopUsers}
        editingUser={editingUser}
        onSubmitStaff={handleSubmitStaff}
        isLiveMode={isLiveMode}
        isSaving={inviteSaving}
        submitError={inviteError}
        onSubmitLiveInvite={handleSubmitLiveInvite}
      />
    </div>
  );
}
