import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { AlertCircle, CheckCircle2, RotateCcw, X } from 'lucide-react';
import { Button } from '../../components/ui';
import { useI18n } from '../../i18n';
import type { DbMemberRole } from '../../types/database.types';
import { AddCustomerModal } from './components/AddCustomerModal';
import { CustomerDetailsDrawer } from './components/CustomerDetailsDrawer';
import { CustomerListSection } from './components/CustomerListSection';
import {
  CustomersFilterBar,
  type CustomerStatusFilter,
} from './components/CustomersFilterBar';
import { CustomersHeader } from './components/CustomersHeader';
import { CustomerSummaryCards } from './components/CustomerSummaryCards';
import { DHAKA_AREAS, MOCK_CUSTOMERS_DATA } from './data/mockCustomersData';
import {
  createShopCustomer,
  fetchShopCustomers,
  resolveCustomersErrorMessage,
  toggleShopCustomerStatus,
} from './services/customersApi';
import type {
  CustomerRecord,
  NewCustomerFormValues,
} from './types/customer.types';
import { normalizeBdPhone } from './utils/phone';

export interface CustomersLiveContext {
  organizationId: string;
  shopName: string;
  memberRole: DbMemberRole;
}

export interface CustomersRepositoryAdapter {
  fetchShopCustomers: typeof fetchShopCustomers;
  createShopCustomer: typeof createShopCustomer;
  toggleShopCustomerStatus: typeof toggleShopCustomerStatus;
}

const DEFAULT_CUSTOMER_REPOSITORY: CustomersRepositoryAdapter = {
  fetchShopCustomers,
  createShopCustomer,
  toggleShopCustomerStatus,
};

export interface CustomersPageProps {
  onNewJobClick: (customerId?: string) => void;
  customers?: CustomerRecord[];
  onCustomersChange?: Dispatch<SetStateAction<CustomerRecord[]>>;
  initialCustomerId?: string | null;
  onInitialCustomerHandled?: () => void;
  liveContext?: CustomersLiveContext | null;
  externalLiveState?: {
    isLoading: boolean;
    error: string | null;
    onRefresh: () => Promise<void>;
  };
  repository?: CustomersRepositoryAdapter;
}

type CustomersNotice =
  | { kind: 'added'; name: string }
  | { kind: 'addedDuplicate'; name: string; count: number }
  | { kind: 'archived'; name: string }
  | { kind: 'reactivated'; name: string };

export function CustomersPage({
  onNewJobClick,
  customers: controlledCustomers,
  onCustomersChange,
  initialCustomerId = null,
  onInitialCustomerHandled,
  liveContext = null,
  externalLiveState,
  repository = DEFAULT_CUSTOMER_REPOSITORY,
}: CustomersPageProps) {
  const { t, formatNumber } = useI18n();
  const isLiveMode = Boolean(liveContext?.organizationId);
  const useExternalLiveState = Boolean(isLiveMode && externalLiveState);
  const canManageCustomers =
    !isLiveMode ||
    liveContext?.memberRole === 'owner' ||
    liveContext?.memberRole === 'manager';

  // Demo-mode local/shared state
  const [internalCustomers, setInternalCustomers] =
    useState<CustomerRecord[]>(MOCK_CUSTOMERS_DATA);
  const demoCustomers = controlledCustomers ?? internalCustomers;
  const setDemoCustomers = onCustomersChange ?? setInternalCustomers;

  // Live-mode state (kept strictly isolated from mock data)
  const [internalLiveCustomers, setInternalLiveCustomers] = useState<
    CustomerRecord[]
  >([]);
  const [internalLiveLoading, setInternalLiveLoading] =
    useState<boolean>(isLiveMode);
  const [internalLiveLoadError, setInternalLiveLoadError] = useState<
    string | null
  >(null);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  const customers = isLiveMode
    ? useExternalLiveState
      ? controlledCustomers ?? []
      : internalLiveCustomers
    : demoCustomers;
  const liveLoading = useExternalLiveState
    ? externalLiveState!.isLoading
    : internalLiveLoading;
  const liveLoadError = useExternalLiveState
    ? externalLiveState!.error
    : internalLiveLoadError;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedArea, setSelectedArea] = useState('All');
  const [selectedStatus, setSelectedStatus] =
    useState<CustomerStatusFilter>('All');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    null
  );
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [notice, setNotice] = useState<CustomersNotice | null>(null);

  const loadLiveCustomers = useCallback(async () => {
    if (!liveContext?.organizationId) return;
    if (useExternalLiveState && externalLiveState) {
      await externalLiveState.onRefresh();
      return;
    }
    const seq = ++requestSeqRef.current;
    setInternalLiveLoading(true);
    setInternalLiveLoadError(null);
    try {
      const records = await repository.fetchShopCustomers(
        liveContext.organizationId,
        { memberRole: liveContext.memberRole }
      );
      if (seq !== requestSeqRef.current) return;
      setInternalLiveCustomers(records);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setInternalLiveCustomers([]);
      setInternalLiveLoadError(resolveCustomersErrorMessage(err, t));
    } finally {
      if (seq === requestSeqRef.current) {
        setInternalLiveLoading(false);
      }
    }
  }, [
    externalLiveState,
    liveContext?.organizationId,
    liveContext?.memberRole,
    repository,
    t,
    useExternalLiveState,
  ]);

  useEffect(() => {
    if (!liveContext?.organizationId) {
      setInternalLiveLoading(false);
      setInternalLiveLoadError(null);
      return;
    }
    setSelectedCustomerId(null);
    setNotice(null);
    if (!useExternalLiveState) {
      void loadLiveCustomers();
    }
  }, [liveContext?.organizationId, loadLiveCustomers, useExternalLiveState]);

  useEffect(() => {
    if (!initialCustomerId) return;
    setSelectedCustomerId(initialCustomerId);
    onInitialCustomerHandled?.();
  }, [initialCustomerId, onInitialCustomerHandled]);

  const availableAreas = useMemo(() => {
    const areaSet = new Set(DHAKA_AREAS);
    customers.forEach((c) => {
      if (c.area.trim()) areaSet.add(c.area.trim());
    });
    return Array.from(areaSet);
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const trimmed = searchQuery.trim().toLowerCase();
    const compactPhoneQuery = normalizeBdPhone(trimmed);

    return customers.filter((customer) => {
      if (selectedArea !== 'All' && customer.area !== selectedArea) {
        return false;
      }

      if (selectedStatus !== 'All' && customer.status !== selectedStatus) {
        return false;
      }

      if (!trimmed) {
        return true;
      }

      const matchesName = customer.name.toLowerCase().includes(trimmed);
      const matchesCode = customer.customerCode.toLowerCase().includes(trimmed);
      const primaryPhoneCompact = normalizeBdPhone(customer.phone);
      const altPhoneCompact = normalizeBdPhone(customer.alternativePhone ?? '');
      const matchesPhone =
        compactPhoneQuery.length > 0 &&
        (primaryPhoneCompact.includes(compactPhoneQuery) ||
          altPhoneCompact.includes(compactPhoneQuery));

      return matchesName || matchesCode || matchesPhone;
    });
  }, [customers, searchQuery, selectedArea, selectedStatus]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedArea !== 'All' ||
    selectedStatus !== 'All';

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedArea('All');
    setSelectedStatus('All');
  };

  const handleAddCustomer = async (values: NewCustomerFormValues) => {
    if (!isLiveMode || !liveContext) {
      const nextNumber = 101 + demoCustomers.length;
      const newCustomer: CustomerRecord = {
        id: `cust-demo-${Date.now()}`,
        customerCode: `CUST-${nextNumber}`,
        name: values.name,
        phone: values.phone,
        alternativePhone: values.alternativePhone || undefined,
        address: values.address,
        area: values.area,
        notes: values.notes || undefined,
        status: 'Active',
        isNewThisMonth: true,
        totalJobs: 0,
        outstandingDue: 0,
        lastServiceDate: 'Not serviced yet',
        appliances: [],
        recentHistory: [],
      };

      setDemoCustomers((prev) => [newCustomer, ...prev]);
      setNotice({ kind: 'added', name: newCustomer.name });
      return;
    }

    setIsCreating(true);
    setCreateError(null);
    try {
      const result = await repository.createShopCustomer(
        liveContext.organizationId,
        values
      );
      await loadLiveCustomers();
      setNotice(
        result.duplicateWarning
          ? {
              kind: 'addedDuplicate',
              name: values.name,
              count: result.duplicateCount,
            }
          : { kind: 'added', name: values.name }
      );
    } catch (err) {
      const message = resolveCustomersErrorMessage(err, t);
      setCreateError(message);
      throw err;
    } finally {
      setIsCreating(false);
    }
  };

  const handleToggleCustomerStatus = async (target: CustomerRecord) => {
    if (!isLiveMode || !liveContext) {
      const nextStatus = target.status === 'Active' ? 'Archived' : 'Active';
      setDemoCustomers((prev) =>
        prev.map((c) => (c.id === target.id ? { ...c, status: nextStatus } : c))
      );
      setNotice({
        kind: nextStatus === 'Archived' ? 'archived' : 'reactivated',
        name: target.name,
      });
      return;
    }

    const targetDbStatus = target.status === 'Active' ? 'archived' : 'active';
    setIsUpdatingStatus(true);
    setStatusError(null);
    try {
      const resultStatus = await repository.toggleShopCustomerStatus(
        liveContext.organizationId,
        target.id,
        targetDbStatus
      );
      await loadLiveCustomers();
      setNotice({
        kind: resultStatus === 'archived' ? 'archived' : 'reactivated',
        name: target.name,
      });
    } catch (err) {
      const message = resolveCustomersErrorMessage(err, t);
      setStatusError(message);
      throw err;
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const noticeText = useMemo(() => {
    if (!notice) return null;
    switch (notice.kind) {
      case 'added':
        return t('customers.notices.added', { name: notice.name });
      case 'addedDuplicate':
        return t('customers.live.addedDuplicateNotice', {
          name: notice.name,
          count: formatNumber(notice.count ?? 1),
        });
      case 'archived':
        return t('customers.notices.archived', { name: notice.name });
      case 'reactivated':
        return t('customers.notices.reactivated', { name: notice.name });
    }
  }, [formatNumber, notice, t]);

  return (
    <div className="space-y-6">
      <CustomersHeader
        totalCount={customers.length}
        onAddCustomerClick={() => {
          setCreateError(null);
          setAddModalOpen(true);
        }}
        isLiveMode={isLiveMode}
        shopName={liveContext?.shopName}
        canCreateCustomer={canManageCustomers}
      />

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
            aria-label={t('common.dismiss')}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl hover:bg-white/60 focus-visible:outline-2 focus-visible:outline-primary-600"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {liveLoadError && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-xs text-danger-text sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">
                {t('customers.live.loadErrorTitle')}
              </p>
              <p className="mt-0.5">{liveLoadError}</p>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void loadLiveCustomers()}
            className="shrink-0 self-start sm:self-center"
          >
            {t('customers.live.retryButton')}
          </Button>
        </div>
      )}

      <CustomerSummaryCards customers={customers} />

      <CustomersFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedArea={selectedArea}
        onAreaChange={setSelectedArea}
        selectedStatus={selectedStatus}
        onStatusChange={setSelectedStatus}
        availableAreas={availableAreas}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={handleClearFilters}
        resultCount={filteredCustomers.length}
        totalCount={customers.length}
      />

      <CustomerListSection
        customers={filteredCustomers}
        totalCustomersCount={customers.length}
        isLoading={isLiveMode && liveLoading}
        canCreateCustomer={canManageCustomers}
        onSelectCustomer={(customer) => setSelectedCustomerId(customer.id)}
        onClearFilters={handleClearFilters}
        onAddCustomerClick={() => {
          setCreateError(null);
          setAddModalOpen(true);
        }}
      />

      <CustomerDetailsDrawer
        customer={selectedCustomer}
        onClose={() => {
          setStatusError(null);
          setSelectedCustomerId(null);
        }}
        onNewJobClick={() => onNewJobClick(selectedCustomer?.id)}
        onToggleCustomerStatus={handleToggleCustomerStatus}
        isLiveMode={isLiveMode}
        canManageStatus={canManageCustomers}
        isUpdatingStatus={isUpdatingStatus}
        statusError={statusError}
        onClearStatusError={() => setStatusError(null)}
      />

      <AddCustomerModal
        open={addModalOpen}
        onClose={() => {
          setCreateError(null);
          setAddModalOpen(false);
        }}
        areas={availableAreas}
        existingCustomers={customers}
        onAddCustomer={handleAddCustomer}
        onViewExistingCustomer={(existing) => setSelectedCustomerId(existing.id)}
        isLiveMode={isLiveMode}
        isSubmitting={isCreating}
        submitError={createError}
        onClearSubmitError={() => setCreateError(null)}
      />
    </div>
  );
}
