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
import {
  fetchShopCustomers,
  MOCK_CUSTOMERS_DATA,
  normalizeBdPhone,
  type CustomerRecord,
} from '../customers';
import { ApplianceCategorySections } from './components/ApplianceCategorySections';
import { ApplianceDetailsDrawer } from './components/ApplianceDetailsDrawer';
import { ApplianceFormModal } from './components/ApplianceFormModal';
import { ApplianceListSection } from './components/ApplianceListSection';
import {
  AppliancesFilterBar,
  type ApplianceTypeFilter,
  type AttentionFilter,
  type WarrantyStatusFilter,
} from './components/AppliancesFilterBar';
import { AppliancesHeader } from './components/AppliancesHeader';
import { ApplianceSummaryCards } from './components/ApplianceSummaryCards';
import type { ServiceJobRecord } from '../service-jobs/types/serviceJob.types';
import { MOCK_APPLIANCES_DATA } from './data/mockAppliancesData';
import {
  createShopAppliance,
  deriveApplianceDisplayCode,
  fetchShopAppliances,
  getDhakaTodayIso,
  resolveAppliancesErrorMessage,
  updateShopAppliance,
} from './services/appliancesApi';
import type {
  ApplianceFormValues,
  ApplianceRecord,
  ApplianceType,
} from './types/appliance.types';
import {
  DEMO_REFERENCE_DATE,
  getApplianceAttentionStatus,
  getApplianceWarrantyStatus,
  resolveCustomerForAppliance,
} from './utils/applianceHelpers';

export interface AppliancesLiveContext {
  organizationId: string;
  shopName: string;
  memberRole: DbMemberRole;
}

export interface AppliancesRepositoryAdapter {
  fetchShopAppliances: typeof fetchShopAppliances;
  fetchShopCustomers: typeof fetchShopCustomers;
  createShopAppliance: typeof createShopAppliance;
  updateShopAppliance: typeof updateShopAppliance;
}

const DEFAULT_APPLIANCE_REPOSITORY: AppliancesRepositoryAdapter = {
  fetchShopAppliances,
  fetchShopCustomers,
  createShopAppliance,
  updateShopAppliance,
};

export interface AppliancesPageProps {
  onNavigateToCustomer: (customerId: string) => void;
  appliances?: ApplianceRecord[];
  customers?: CustomerRecord[];
  onAppliancesChange?: Dispatch<SetStateAction<ApplianceRecord[]>>;
  initialApplianceId?: string | null;
  onInitialApplianceHandled?: () => void;
  /** Category to pre-select when arriving from a Dashboard service section. */
  initialApplianceType?: ApplianceType | null;
  onInitialApplianceTypeHandled?: () => void;
  liveContext?: AppliancesLiveContext | null;
  onRefreshLiveCustomers?: () => Promise<void>;
  serviceJobs?: ServiceJobRecord[];
  onViewCategoryJobs?: (type: ApplianceType) => void;
  repository?: AppliancesRepositoryAdapter;
}

type AppliancesNotice = {
  kind: 'added' | 'updated';
  code: string;
  brand: string;
  model: string;
};

export function AppliancesPage({
  onNavigateToCustomer,
  appliances: controlledAppliances,
  customers: controlledCustomers,
  onAppliancesChange,
  initialApplianceId = null,
  onInitialApplianceHandled,
  initialApplianceType = null,
  onInitialApplianceTypeHandled,
  liveContext = null,
  onRefreshLiveCustomers,
  serviceJobs = [],
  onViewCategoryJobs,
  repository = DEFAULT_APPLIANCE_REPOSITORY,
}: AppliancesPageProps) {
  const { t } = useI18n();
  const isLiveMode = Boolean(liveContext?.organizationId);
  const canManageAppliances =
    !isLiveMode ||
    liveContext?.memberRole === 'owner' ||
    liveContext?.memberRole === 'manager';

  // Demo-mode local/shared state
  const [internalAppliances, setInternalAppliances] =
    useState<ApplianceRecord[]>(MOCK_APPLIANCES_DATA);
  const demoAppliances = controlledAppliances ?? internalAppliances;
  const setDemoAppliances = onAppliancesChange ?? setInternalAppliances;

  // Live-mode state (kept strictly isolated from mock data)
  const [liveAppliances, setLiveAppliances] = useState<ApplianceRecord[]>([]);
  const [internalLiveCustomers, setInternalLiveCustomers] = useState<
    CustomerRecord[]
  >([]);
  const [liveLoading, setLiveLoading] = useState<boolean>(isLiveMode);
  const [liveLoadError, setLiveLoadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  const appliances = isLiveMode ? liveAppliances : demoAppliances;
  const customersList = isLiveMode
    ? controlledCustomers ?? internalLiveCustomers
    : controlledCustomers ?? MOCK_CUSTOMERS_DATA;

  const customerMap = useMemo(() => {
    const map = new Map<string, CustomerRecord>();
    customersList.forEach((customer) => map.set(customer.id, customer));
    return map;
  }, [customersList]);

  const customerMapRef = useRef(customerMap);
  customerMapRef.current = customerMap;

  const hasControlledCustomers = Boolean(controlledCustomers);
  const liveOrgId = liveContext?.organizationId ?? null;
  const liveMemberRole = liveContext?.memberRole;
  const tRef = useRef(t);
  tRef.current = t;

  const loadLiveAppliances = useCallback(async () => {
    if (!liveOrgId) return;
    const seq = ++requestSeqRef.current;
    setLiveLoading(true);
    setLiveLoadError(null);
    try {
      let activeCustomers = customerMapRef.current;
      if (!hasControlledCustomers) {
        const fetchedCustomers = await repository.fetchShopCustomers(
          liveOrgId,
          { memberRole: liveMemberRole }
        );
        if (seq !== requestSeqRef.current) return;
        setInternalLiveCustomers(fetchedCustomers);
        activeCustomers = new Map(fetchedCustomers.map((c) => [c.id, c]));
      }

      const records = await repository.fetchShopAppliances(liveOrgId, {
        memberRole: liveMemberRole,
        customerMap: activeCustomers,
      });
      if (seq !== requestSeqRef.current) return;
      setLiveAppliances(records);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setLiveAppliances([]);
      setLiveLoadError(resolveAppliancesErrorMessage(err, tRef.current));
    } finally {
      if (seq === requestSeqRef.current) {
        setLiveLoading(false);
      }
    }
  }, [
    hasControlledCustomers,
    liveMemberRole,
    liveOrgId,
    repository,
  ]);

  useEffect(() => {
    if (!liveContext?.organizationId) {
      setLiveLoading(false);
      setLiveLoadError(null);
      return;
    }
    setSelectedApplianceId(null);
    setNotice(null);
    void loadLiveAppliances();
  }, [liveContext?.organizationId, loadLiveAppliances]);

  // Keep installationAddress synchronized if shared controlledCustomers finishes loading after appliances
  useEffect(() => {
    if (!isLiveMode || !controlledCustomers) return;
    setLiveAppliances((prev) =>
      prev.map((app) => {
        if (app.installationAddress && app.installationAddress !== '—') {
          return app;
        }
        const cust = customerMap.get(app.customerId);
        if (!cust) return app;
        const derived = [cust.address, cust.area]
          .filter(Boolean)
          .join(', ')
          .trim();
        return derived ? { ...app, installationAddress: derived } : app;
      })
    );
  }, [controlledCustomers, customerMap, isLiveMode]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<ApplianceTypeFilter>('All');
  const [selectedBrand, setSelectedBrand] = useState('All');
  const [selectedWarranty, setSelectedWarranty] =
    useState<WarrantyStatusFilter>('All');
  const [selectedAttention, setSelectedAttention] =
    useState<AttentionFilter>('All');

  const [selectedApplianceId, setSelectedApplianceId] = useState<string | null>(
    null
  );
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingAppliance, setEditingAppliance] =
    useState<ApplianceRecord | null>(null);
  const [notice, setNotice] = useState<AppliancesNotice | null>(null);

  useEffect(() => {
    if (!initialApplianceId) return;
    setSelectedApplianceId(initialApplianceId);
    onInitialApplianceHandled?.();
  }, [initialApplianceId, onInitialApplianceHandled]);

  useEffect(() => {
    if (!initialApplianceType) return;
    setSelectedType(initialApplianceType);
    onInitialApplianceTypeHandled?.();
  }, [initialApplianceType, onInitialApplianceTypeHandled]);

  const availableBrands = useMemo(() => {
    const brandSet = new Set(appliances.map((a) => a.brand));
    return Array.from(brandSet).sort((a, b) => a.localeCompare(b));
  }, [appliances]);

  const filteredAppliances = useMemo(() => {
    const trimmed = searchQuery.trim().toLowerCase();
    const compactPhoneQuery = normalizeBdPhone(trimmed);

    return appliances.filter((appliance) => {
      if (
        selectedType !== 'All' &&
        appliance.applianceType !== selectedType
      ) {
        return false;
      }

      if (selectedBrand !== 'All' && appliance.brand !== selectedBrand) {
        return false;
      }

      if (
        selectedWarranty !== 'All' &&
        getApplianceWarrantyStatus(appliance) !== selectedWarranty
      ) {
        return false;
      }

      if (
        selectedAttention !== 'All' &&
        getApplianceAttentionStatus(appliance) !== selectedAttention
      ) {
        return false;
      }

      if (!trimmed) {
        return true;
      }

      const customer = resolveCustomerForAppliance(appliance, customerMap);
      const matchesApplianceId =
        appliance.applianceCode.toLowerCase().includes(trimmed) ||
        appliance.id.toLowerCase().includes(trimmed);
      const matchesBrandOrModel =
        appliance.brand.toLowerCase().includes(trimmed) ||
        appliance.model.toLowerCase().includes(trimmed);
      const matchesSerial = (appliance.serialNumber ?? '')
        .toLowerCase()
        .includes(trimmed);
      const matchesCustomerName = (customer?.name ?? '')
        .toLowerCase()
        .includes(trimmed);
      const matchesCustomerPhone =
        Boolean(customer) &&
        compactPhoneQuery.length > 0 &&
        (normalizeBdPhone(customer?.phone ?? '').includes(compactPhoneQuery) ||
          normalizeBdPhone(customer?.alternativePhone ?? '').includes(
            compactPhoneQuery
          ));

      return (
        matchesApplianceId ||
        matchesBrandOrModel ||
        matchesSerial ||
        matchesCustomerName ||
        matchesCustomerPhone
      );
    });
  }, [
    appliances,
    customerMap,
    searchQuery,
    selectedType,
    selectedBrand,
    selectedWarranty,
    selectedAttention,
  ]);

  const selectedAppliance = useMemo(
    () => appliances.find((a) => a.id === selectedApplianceId) ?? null,
    [appliances, selectedApplianceId]
  );

  const selectedApplianceCustomer = useMemo(
    () =>
      selectedAppliance
        ? resolveCustomerForAppliance(selectedAppliance, customerMap)
        : null,
    [selectedAppliance, customerMap]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedType !== 'All' ||
    selectedBrand !== 'All' ||
    selectedWarranty !== 'All' ||
    selectedAttention !== 'All';

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedType('All');
    setSelectedBrand('All');
    setSelectedWarranty('All');
    setSelectedAttention('All');
  };

  const handleOpenAddModal = () => {
    setSubmitError(null);
    setEditingAppliance(null);
    setFormModalOpen(true);
  };

  const handleOpenEditModal = (appliance: ApplianceRecord) => {
    setSubmitError(null);
    setSelectedApplianceId(null);
    setEditingAppliance(appliance);
    setFormModalOpen(true);
  };

  const handleSubmitAppliance = async (
    values: ApplianceFormValues,
    editingApplianceId?: string
  ) => {
    const applianceType = values.applianceType as ApplianceType;

    if (!isLiveMode || !liveContext) {
      if (editingApplianceId) {
        const updatedAppliance = demoAppliances.find(
          (item) => item.id === editingApplianceId
        );
        setDemoAppliances((prev) =>
          prev.map((item) =>
            item.id === editingApplianceId
              ? {
                  ...item,
                  customerId: values.customerId,
                  applianceType,
                  brand: values.brand,
                  model: values.model,
                  serialNumber: values.serialNumber || undefined,
                  purchaseDate: values.purchaseDate,
                  installationDate: values.installationDate,
                  warrantyStartDate: values.warrantyStartDate || undefined,
                  warrantyExpiryDate: values.warrantyExpiryDate || undefined,
                  installationAddress: values.installationAddress,
                  notes: values.notes || undefined,
                }
              : item
          )
        );
        setNotice({
          kind: 'updated',
          code: updatedAppliance?.applianceCode ?? '',
          brand: values.brand,
          model: values.model,
        });
        return;
      }

      const nextNumber = 101 + demoAppliances.length;
      const newAppliance: ApplianceRecord = {
        id: `app-demo-${Date.now()}`,
        applianceCode: `APP-${nextNumber}`,
        customerId: values.customerId,
        applianceType,
        brand: values.brand,
        model: values.model,
        serialNumber: values.serialNumber || undefined,
        purchaseDate: values.purchaseDate,
        installationDate: values.installationDate,
        warrantyStartDate: values.warrantyStartDate || undefined,
        warrantyExpiryDate: values.warrantyExpiryDate || undefined,
        installationAddress: values.installationAddress,
        notes: values.notes || undefined,
        serviceHistory: [],
      };

      setDemoAppliances((prev) => [newAppliance, ...prev]);
      setNotice({
        kind: 'added',
        code: newAppliance.applianceCode,
        brand: newAppliance.brand,
        model: newAppliance.model,
      });
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      if (editingApplianceId) {
        const updatedId = await repository.updateShopAppliance(
          liveContext.organizationId,
          editingApplianceId,
          values
        );
        await Promise.all([
          loadLiveAppliances(),
          onRefreshLiveCustomers ? onRefreshLiveCustomers() : Promise.resolve(),
        ]);
        setNotice({
          kind: 'updated',
          code: deriveApplianceDisplayCode(updatedId),
          brand: values.brand,
          model: values.model,
        });
      } else {
        const createdId = await repository.createShopAppliance(
          liveContext.organizationId,
          values
        );
        await Promise.all([
          loadLiveAppliances(),
          onRefreshLiveCustomers ? onRefreshLiveCustomers() : Promise.resolve(),
        ]);
        setNotice({
          kind: 'added',
          code: deriveApplianceDisplayCode(createdId),
          brand: values.brand,
          model: values.model,
        });
      }
    } catch (err) {
      const message = resolveAppliancesErrorMessage(err, t);
      setSubmitError(message);
      throw err;
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <AppliancesHeader
        totalCount={appliances.length}
        onAddApplianceClick={handleOpenAddModal}
        isLiveMode={isLiveMode}
        shopName={liveContext?.shopName}
        canManageAppliances={canManageAppliances}
      />

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-success-border bg-success-bg px-4 py-3 text-xs font-medium text-success-text"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {notice.kind === 'updated'
              ? t(
                  isLiveMode
                    ? 'appliancesModule.live.liveUpdated'
                    : 'appliancesModule.notices.demoUpdated',
                  {
                    code: notice.code,
                    brand: notice.brand,
                    model: notice.model,
                  }
                )
              : t(
                  isLiveMode
                    ? 'appliancesModule.live.liveAdded'
                    : 'appliancesModule.notices.demoAdded',
                  {
                    code: notice.code,
                    brand: notice.brand,
                    model: notice.model,
                  }
                )}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label={t('appliancesModule.notices.dismiss')}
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
                {t('appliancesModule.live.loadErrorTitle')}
              </p>
              <p className="mt-0.5">{liveLoadError}</p>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void loadLiveAppliances()}
            className="shrink-0 self-start sm:self-center"
          >
            {t('appliancesModule.live.retryButton')}
          </Button>
        </div>
      )}

      <ApplianceSummaryCards appliances={appliances} />

      <ApplianceCategorySections
        appliances={appliances}
        serviceJobs={serviceJobs}
        selectedType={selectedType}
        onSelectCategory={(type) => {
          setSelectedType(type);
          window.requestAnimationFrame(() => {
            document
              .getElementById('appliance-list-section')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
        }}
        onViewCategoryJobs={onViewCategoryJobs}
      />

      <AppliancesFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedType={selectedType}
        onTypeChange={setSelectedType}
        selectedBrand={selectedBrand}
        onBrandChange={setSelectedBrand}
        selectedWarranty={selectedWarranty}
        onWarrantyChange={setSelectedWarranty}
        selectedAttention={selectedAttention}
        onAttentionChange={setSelectedAttention}
        availableBrands={availableBrands}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={handleClearFilters}
        resultCount={filteredAppliances.length}
        totalCount={appliances.length}
      />

      <div id="appliance-list-section" className="scroll-mt-24">
        <ApplianceListSection
        appliances={filteredAppliances}
        totalAppliancesCount={appliances.length}
        customerMap={customerMap}
        isLoading={isLiveMode && liveLoading}
        canManageAppliances={canManageAppliances}
        onSelectAppliance={(appliance) => setSelectedApplianceId(appliance.id)}
        onClearFilters={handleClearFilters}
          onAddApplianceClick={handleOpenAddModal}
        />
      </div>

      <ApplianceDetailsDrawer
        appliance={selectedAppliance}
        customer={selectedApplianceCustomer}
        canEditAppliance={canManageAppliances}
        onClose={() => setSelectedApplianceId(null)}
        onEditAppliance={handleOpenEditModal}
        onNavigateToCustomer={onNavigateToCustomer}
      />

      <ApplianceFormModal
        open={formModalOpen}
        onClose={() => {
          setSubmitError(null);
          setFormModalOpen(false);
          setEditingAppliance(null);
        }}
        customers={customersList}
        editingAppliance={editingAppliance}
        onSubmitAppliance={handleSubmitAppliance}
        isLiveMode={isLiveMode}
        isSubmitting={isSubmitting}
        submitError={submitError}
        onClearSubmitError={() => setSubmitError(null)}
        referenceDate={isLiveMode ? getDhakaTodayIso() : DEMO_REFERENCE_DATE}
      />
    </div>
  );
}
