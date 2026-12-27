import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Info,
  MapPin,
  Phone,
  Plus,
  Tv,
  UserPlus,
  X,
} from 'lucide-react';
import { Badge, Button, Input, Modal, ModalBody } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { cn } from '../../../utils/cn';
import {
  APPLIANCE_TYPE_OPTIONS,
  DEMO_REFERENCE_DATE,
} from '../../appliances';
import type {
  ApplianceRecord,
  ApplianceType,
} from '../../appliances/types/appliance.types';
import {
  getApplianceCustomerStatusLabel,
  getApplianceTypeLabel,
} from '../../appliances/utils/applianceL10n';
import { normalizeBdPhone, type CustomerRecord } from '../../customers';
import { DHAKA_AREAS } from '../../customers/data/mockCustomersData';
import { getLocalizedDhakaArea } from '../../customers/utils/customerL10n';
import {
  formatBdPhoneDisplay,
  isValidBdMobile,
} from '../../customers/utils/phone';
import type { JobPriority, TechnicianOverviewItem } from '../../dashboard';
import { getTechnicianAvailabilityLabel } from '../../dashboard/utils/dashboardL10n';
import type {
  CreateServiceJobFormValues,
  ServiceTypeOption,
} from '../types/serviceJob.types';
import { SERVICE_TYPE_OPTIONS } from '../utils/serviceJobHelpers';
import {
  formatLocalizedSpecialty,
  getJobPriorityLabel,
  getServiceJobStatusLabel,
  getServiceTypeLabel,
} from '../utils/serviceJobL10n';

export interface CreateJobPrefill {
  customerId?: string;
  applianceId?: string;
  serviceType?: ServiceTypeOption;
  issueSummary?: string;
  followUpOfJobId?: string;
  followUpOfJobNumber?: string;
}

export type SelectableTechnician = TechnicianOverviewItem & {
  accountStatus?: 'Active' | 'Suspended';
};

export interface CreateServiceJobModalProps {
  open: boolean;
  onClose: () => void;
  customers: CustomerRecord[];
  appliances: ApplianceRecord[];
  technicians: SelectableTechnician[];
  prefill?: CreateJobPrefill | null;
  isLiveMode?: boolean;
  liveShopName?: string;
  onQuickAddCustomer: (payload: {
    name: string;
    phone: string;
    area: string;
    address: string;
  }) => Promise<CustomerRecord> | CustomerRecord;
  onQuickAddAppliance: (payload: {
    customerId: string;
    applianceType: ApplianceType;
    brand: string;
    model: string;
    serialNumber: string;
    installationAddress: string;
  }) => Promise<ApplianceRecord> | ApplianceRecord;
  onCreateJob: (values: CreateServiceJobFormValues) => Promise<void> | void;
}

type FormErrors = Partial<Record<keyof CreateServiceJobFormValues, string>>;

interface QuickCustomerErrors {
  name?: string;
  phone?: string;
  area?: string;
  address?: string;
}

interface QuickApplianceErrors {
  applianceType?: string;
  brand?: string;
  model?: string;
  installationAddress?: string;
}

function buildInitialValues(
  prefill?: CreateJobPrefill | null
): CreateServiceJobFormValues {
  return {
    customerId: prefill?.customerId ?? '',
    applianceId: prefill?.applianceId ?? '',
    serviceType: prefill?.serviceType ?? 'Repair',
    issueSummary: prefill?.issueSummary ?? '',
    priority: 'Normal',
    scheduledDate: DEMO_REFERENCE_DATE,
    scheduledTime: '10:30',
    primaryTechnicianId: '',
    supportingTechnicianIds: [],
    estimatedCharge: '',
    notes: '',
    followUpOfJobId: prefill?.followUpOfJobId,
    followUpOfJobNumber: prefill?.followUpOfJobNumber,
  };
}

const selectBaseClasses =
  'h-10 w-full rounded-lg border bg-surface px-3 text-sm text-text-primary transition-all duration-150 focus:outline-none focus:ring-3';

export function CreateServiceJobModal({
  open,
  onClose,
  customers,
  appliances,
  technicians,
  prefill = null,
  isLiveMode = false,
  liveShopName,
  onQuickAddCustomer,
  onQuickAddAppliance,
  onCreateJob,
}: CreateServiceJobModalProps) {
  const { t, formatPhone } = useI18n();
  const [values, setValues] = useState<CreateServiceJobFormValues>(() =>
    buildInitialValues(prefill)
  );
  const [errors, setErrors] = useState<FormErrors>({});

  // Quick Add Customer inline state
  const [showQuickCustomer, setShowQuickCustomer] = useState(false);
  const [qcName, setQcName] = useState('');
  const [qcPhone, setQcPhone] = useState('');
  const [qcArea, setQcArea] = useState('');
  const [qcAddress, setQcAddress] = useState('');
  const [qcErrors, setQcErrors] = useState<QuickCustomerErrors>({});

  // Quick Add Appliance inline state
  const [showQuickAppliance, setShowQuickAppliance] = useState(false);
  const [qaType, setQaType] = useState<ApplianceType | ''>('');
  const [qaBrand, setQaBrand] = useState('');
  const [qaModel, setQaModel] = useState('');
  const [qaSerial, setQaSerial] = useState('');
  const [qaAddress, setQaAddress] = useState('');
  const [qaErrors, setQaErrors] = useState<QuickApplianceErrors>({});
  const [quickCustomerSaving, setQuickCustomerSaving] = useState(false);
  const [quickCustomerError, setQuickCustomerError] = useState<string | null>(
    null
  );
  const [quickApplianceSaving, setQuickApplianceSaving] = useState(false);
  const [quickApplianceError, setQuickApplianceError] = useState<string | null>(
    null
  );
  const [submitSaving, setSubmitSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setValues(buildInitialValues(prefill));
    setErrors({});
    setShowQuickCustomer(false);
    setShowQuickAppliance(false);
    setQcName('');
    setQcPhone('');
    setQcArea('');
    setQcAddress('');
    setQcErrors({});
    setQaType('');
    setQaBrand('');
    setQaModel('');
    setQaSerial('');
    setQaAddress('');
    setQaErrors({});
    setQuickCustomerSaving(false);
    setQuickCustomerError(null);
    setQuickApplianceSaving(false);
    setQuickApplianceError(null);
    setSubmitSaving(false);
    setSubmitError(null);
  }, [open, prefill]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === values.customerId) ?? null,
    [customers, values.customerId]
  );

  const customerAppliances = useMemo(
    () =>
      values.customerId
        ? appliances.filter((a) => a.customerId === values.customerId)
        : [],
    [appliances, values.customerId]
  );

  const duplicateQuickCustomer = useMemo(() => {
    const normalized = normalizeBdPhone(qcPhone);
    if (normalized.length < 11) return null;
    return (
      customers.find(
        (c) =>
          normalizeBdPhone(c.phone) === normalized ||
          (Boolean(c.alternativePhone) &&
            normalizeBdPhone(c.alternativePhone ?? '') === normalized)
      ) ?? null
    );
  }, [customers, qcPhone]);

  const validateJob = (formValues: CreateServiceJobFormValues): FormErrors => {
    const nextErrors: FormErrors = {};
    const cust = customers.find((c) => c.id === formValues.customerId);

    if (!formValues.customerId) {
      nextErrors.customerId = t(
        'serviceJobsModule.createModal.validation.customerRequired'
      );
    } else if (cust?.status === 'Archived') {
      nextErrors.customerId = t(
        'serviceJobsModule.createModal.validation.archivedCustomer'
      );
    }

    if (!formValues.applianceId) {
      nextErrors.applianceId = t(
        'serviceJobsModule.createModal.validation.applianceRequired'
      );
    } else {
      const app = appliances.find((a) => a.id === formValues.applianceId);
      if (!app || app.customerId !== formValues.customerId) {
        nextErrors.applianceId = t(
          'serviceJobsModule.createModal.validation.applianceMismatch'
        );
      }
    }

    if (formValues.issueSummary.trim().length < 5) {
      nextErrors.issueSummary = t(
        'serviceJobsModule.createModal.validation.issueRequired'
      );
    }

    if (!formValues.scheduledDate) {
      nextErrors.scheduledDate = t(
        'serviceJobsModule.createModal.validation.scheduledDateRequired'
      );
    }

    if (formValues.estimatedCharge.trim()) {
      const num = Number(formValues.estimatedCharge);
      if (Number.isNaN(num) || num < 0) {
        nextErrors.estimatedCharge = t(
          'serviceJobsModule.createModal.validation.invalidEstimatedCharge'
        );
      }
    }

    if (
      formValues.supportingTechnicianIds.length > 0 &&
      !formValues.primaryTechnicianId
    ) {
      nextErrors.primaryTechnicianId = t(
        'serviceJobsModule.createModal.validation.supportingNeedsPrimary'
      );
    }

    return nextErrors;
  };

  const handleSelectCustomer = (customerId: string) => {
    const updated: CreateServiceJobFormValues = {
      ...values,
      customerId,
      applianceId: '',
    };
    setValues(updated);
    setShowQuickAppliance(false);
    setQaErrors({});
    if (errors.customerId || errors.applianceId) {
      const revalidated = validateJob(updated);
      setErrors((prev) => ({
        ...prev,
        customerId: revalidated.customerId,
        applianceId: undefined,
      }));
    }
  };

  const handleSaveQuickCustomer = async () => {
    if (quickCustomerSaving) return;
    const nextErr: QuickCustomerErrors = {};
    if (qcName.trim().length < 2) {
      nextErr.name = t('serviceJobsModule.createModal.validation.quickCustName');
    }
    if (!qcPhone.trim() || !isValidBdMobile(qcPhone)) {
      nextErr.phone = t(
        'serviceJobsModule.createModal.validation.quickCustPhone'
      );
    }
    if (!qcArea.trim()) {
      nextErr.area = t('serviceJobsModule.createModal.validation.quickCustArea');
    }
    if (qcAddress.trim().length < 5) {
      nextErr.address = t(
        'serviceJobsModule.createModal.validation.quickCustAddress'
      );
    }

    if (duplicateQuickCustomer && duplicateQuickCustomer.status !== 'Archived') {
      // Never create a second customer with the same mobile number.
      setValues((prev) => ({
        ...prev,
        customerId: duplicateQuickCustomer.id,
        applianceId: '',
      }));
      setErrors((prev) => ({ ...prev, customerId: undefined }));
      setShowQuickCustomer(false);
      setQcName('');
      setQcPhone('');
      setQcArea('');
      setQcAddress('');
      setQcErrors({});
      return;
    }
    if (duplicateQuickCustomer) {
      nextErr.phone = t('serviceJobsModule.createModal.duplicatePhoneAlert', {
        name: duplicateQuickCustomer.name,
        status: getApplianceCustomerStatusLabel(duplicateQuickCustomer.status, t),
      });
    }

    if (Object.keys(nextErr).length > 0) {
      setQcErrors(nextErr);
      return;
    }

    setQuickCustomerSaving(true);
    setQuickCustomerError(null);
    try {
      const created = await onQuickAddCustomer({
        name: qcName.trim(),
        phone: formatBdPhoneDisplay(qcPhone),
        area: qcArea.trim(),
        address: qcAddress.trim(),
      });

      setValues((prev) => ({
        ...prev,
        customerId: created.id,
        applianceId: '',
      }));
      setErrors((prev) => ({ ...prev, customerId: undefined }));
      setShowQuickCustomer(false);
      setQcName('');
      setQcPhone('');
      setQcArea('');
      setQcAddress('');
      setQcErrors({});
    } catch (err) {
      setQuickCustomerError(
        err instanceof Error
          ? err.message
          : t('serviceJobsModule.live.errors.generic')
      );
    } finally {
      setQuickCustomerSaving(false);
    }
  };

  const handleOpenQuickAppliance = () => {
    if (!selectedCustomer) return;
    setShowQuickAppliance((prev) => {
      const next = !prev;
      if (next && !qaAddress) {
        setQaAddress(
          `${selectedCustomer.address}, ${getLocalizedDhakaArea(
            selectedCustomer.area,
            t
          )}, ${t('customers.dhakaCityLabel')}`
        );
      }
      return next;
    });
    setQaErrors({});
    setQuickApplianceError(null);
  };

  const handleSaveQuickAppliance = async () => {
    if (!selectedCustomer || quickApplianceSaving) return;
    const nextErr: QuickApplianceErrors = {};
    if (!qaType) {
      nextErr.applianceType = t(
        'serviceJobsModule.createModal.validation.quickAppType'
      );
    }
    if (qaBrand.trim().length < 2) {
      nextErr.brand = t(
        'serviceJobsModule.createModal.validation.quickAppBrand'
      );
    }
    if (qaModel.trim().length < 2) {
      nextErr.model = t(
        'serviceJobsModule.createModal.validation.quickAppModel'
      );
    }
    if (qaAddress.trim().length < 5) {
      nextErr.installationAddress = t(
        'serviceJobsModule.createModal.validation.quickAppAddress'
      );
    }

    if (Object.keys(nextErr).length > 0) {
      setQaErrors(nextErr);
      return;
    }

    setQuickApplianceSaving(true);
    setQuickApplianceError(null);
    try {
      const created = await onQuickAddAppliance({
        customerId: selectedCustomer.id,
        applianceType: qaType as ApplianceType,
        brand: qaBrand.trim(),
        model: qaModel.trim(),
        serialNumber: qaSerial.trim(),
        installationAddress: qaAddress.trim(),
      });

      setValues((prev) => ({ ...prev, applianceId: created.id }));
      setErrors((prev) => ({ ...prev, applianceId: undefined }));
      setShowQuickAppliance(false);
      setQaType('');
      setQaBrand('');
      setQaModel('');
      setQaSerial('');
      setQaAddress('');
      setQaErrors({});
    } catch (err) {
      setQuickApplianceError(
        err instanceof Error
          ? err.message
          : t('serviceJobsModule.live.errors.generic')
      );
    } finally {
      setQuickApplianceSaving(false);
    }
  };

  const handlePrimaryTechChange = (techId: string) => {
    setValues((prev) => ({
      ...prev,
      primaryTechnicianId: techId,
      supportingTechnicianIds: techId
        ? prev.supportingTechnicianIds.filter((id) => id !== techId)
        : [],
    }));
    if (errors.primaryTechnicianId) {
      setErrors((prev) => ({ ...prev, primaryTechnicianId: undefined }));
    }
  };

  const handleToggleSupportingTech = (techId: string) => {
    setValues((prev) => {
      const exists = prev.supportingTechnicianIds.includes(techId);
      return {
        ...prev,
        supportingTechnicianIds: exists
          ? prev.supportingTechnicianIds.filter((id) => id !== techId)
          : [...prev.supportingTechnicianIds, techId],
      };
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitSaving) return;
    const validationErrors = validateJob(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSubmitSaving(true);
    setSubmitError(null);
    try {
      await onCreateJob({
        ...values,
        issueSummary: values.issueSummary.trim(),
        estimatedCharge: isLiveMode ? '' : values.estimatedCharge.trim(),
        notes: values.notes.trim(),
      });
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : t('serviceJobsModule.live.errors.generic')
      );
    } finally {
      setSubmitSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitSaving && !quickCustomerSaving && !quickApplianceSaving) {
          onClose();
        }
      }}
      title={
        values.followUpOfJobNumber
          ? t('serviceJobsModule.createModal.followUpTitle', {
              jobNumber: values.followUpOfJobNumber,
            })
          : t('serviceJobsModule.createModal.title')
      }
      description={t('serviceJobsModule.createModal.description')}
      size="lg"
      footer={
        <>
          <Button
            variant="secondary"
            disabled={submitSaving || quickCustomerSaving || quickApplianceSaving}
            onClick={onClose}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type="submit"
            form="create-service-job-form"
            variant="primary"
            disabled={submitSaving || quickCustomerSaving || quickApplianceSaving}
          >
            {submitSaving
              ? t('serviceJobsModule.live.creatingJob')
              : t('serviceJobsModule.createModal.submitButton')}
          </Button>
        </>
      }
    >
      <form id="create-service-job-form" onSubmit={handleSubmit} noValidate>
        <ModalBody className="space-y-5">
          <div className="flex items-start gap-2.5 rounded-lg border border-info-border bg-info-bg px-3.5 py-2.5 text-xs leading-5 text-info-text">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {isLiveMode ? (
              <span>
                {t('serviceJobsModule.live.createBanner', {
                  shopName: liveShopName ?? '',
                })}
              </span>
            ) : (
              <span>
                <strong>{t('serviceJobsModule.createModal.demoModeStrong')}</strong>{' '}
                {t('serviceJobsModule.createModal.demoWarning')}
              </span>
            )}
          </div>

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs text-danger-text"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{submitError}</span>
            </div>
          )}

          {values.followUpOfJobNumber && (
            <div className="rounded-lg border border-primary-600/20 bg-primary-50 px-3.5 py-2.5 text-xs text-primary-800">
              {t('serviceJobsModule.createModal.followUpNotice', {
                jobNumber: values.followUpOfJobNumber,
              })}
            </div>
          )}

          {/* 1. Customer Selection + Inline Quick Add */}
          <section className="space-y-3 rounded-xl border border-border-default bg-canvas p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="job-customer-select"
                className="text-[13px] font-semibold text-text-primary"
              >
                {t('serviceJobsModule.createModal.stepCustomerLabel')}{' '}
                <span className="text-danger-600" aria-hidden="true">
                  *
                </span>
              </label>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                leftIcon={
                  showQuickCustomer ? (
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  )
                }
                onClick={() => setShowQuickCustomer((prev) => !prev)}
              >
                {showQuickCustomer
                  ? t('serviceJobsModule.createModal.closeQuickAdd')
                  : t('serviceJobsModule.createModal.quickAddCustomerButton')}
              </Button>
            </div>

            <div>
              <select
                id="job-customer-select"
                required
                value={values.customerId}
                onChange={(event) => handleSelectCustomer(event.target.value)}
                aria-invalid={Boolean(errors.customerId) || undefined}
                aria-describedby={
                  errors.customerId ? 'job-customer-error' : undefined
                }
                className={cn(
                  selectBaseClasses,
                  errors.customerId
                    ? 'border-danger-600 focus:border-danger-600 focus:ring-danger-600/15'
                    : 'border-border-strong focus:border-primary-600 focus:ring-primary-600/15'
                )}
              >
                <option value="">
                  {t('serviceJobsModule.createModal.selectCustomerPlaceholder')}
                </option>
                {customers.map((customer) => {
                  const isArchived = customer.status === 'Archived';
                  return (
                    <option
                      key={customer.id}
                      value={customer.id}
                      disabled={isArchived}
                    >
                      {customer.name} · {formatPhone(customer.phone)} (
                      {getLocalizedDhakaArea(customer.area, t)})
                      {isArchived
                        ? ` — ${t('serviceJobsModule.createModal.archivedSuffix')}`
                        : ''}
                    </option>
                  );
                })}
              </select>
              {errors.customerId && (
                <p
                  id="job-customer-error"
                  className="mt-1.5 text-xs font-medium text-danger-text"
                >
                  {errors.customerId}
                </p>
              )}
            </div>

            {selectedCustomer && !showQuickCustomer && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-border-default bg-surface px-3 py-2 text-xs text-text-secondary">
                <span className="inline-flex items-center gap-1 font-medium text-primary-600 tabular-nums">
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  {formatPhone(selectedCustomer.phone)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
                  {selectedCustomer.address},{' '}
                  {getLocalizedDhakaArea(selectedCustomer.area, t)}
                </span>
              </div>
            )}

            {showQuickCustomer && (
              <div className="space-y-3 rounded-lg border border-primary-600/25 bg-surface p-3.5">
                <p className="text-xs font-semibold text-primary-800">
                  {t('serviceJobsModule.createModal.quickAddCustomerTitle')}
                </p>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    label={t('serviceJobsModule.createModal.quickCustomerNameLabel')}
                    placeholder={t(
                      'serviceJobsModule.createModal.quickCustomerNamePlaceholder'
                    )}
                    required
                    value={qcName}
                    onChange={(e) => {
                      setQcName(e.target.value);
                      if (qcErrors.name) {
                        setQcErrors((p) => ({ ...p, name: undefined }));
                      }
                    }}
                    error={qcErrors.name}
                  />

                  <Input
                    label={t('serviceJobsModule.createModal.quickCustomerPhoneLabel')}
                    type="tel"
                    leftAddon="+88"
                    placeholder={t(
                      'serviceJobsModule.createModal.quickCustomerPhonePlaceholder'
                    )}
                    required
                    value={qcPhone}
                    onChange={(e) => {
                      setQcPhone(e.target.value);
                      if (qcErrors.phone) {
                        setQcErrors((p) => ({ ...p, phone: undefined }));
                      }
                    }}
                    error={qcErrors.phone}
                  />
                </div>

                {duplicateQuickCustomer && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-warning-border bg-warning-bg px-3 py-2 text-xs text-warning-text"
                  >
                    <AlertTriangle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {t('serviceJobsModule.createModal.duplicatePhoneAlert', {
                        name: duplicateQuickCustomer.name,
                        status: getApplianceCustomerStatusLabel(
                          duplicateQuickCustomer.status,
                          t
                        ),
                      })}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="quick-customer-area"
                      className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
                    >
                      {t('serviceJobsModule.createModal.areaLabel')}{' '}
                      <span className="text-danger-600">*</span>
                    </label>
                    <select
                      id="quick-customer-area"
                      value={qcArea}
                      onChange={(e) => {
                        setQcArea(e.target.value);
                        if (qcErrors.area) {
                          setQcErrors((p) => ({ ...p, area: undefined }));
                        }
                      }}
                      className={cn(
                        selectBaseClasses,
                        qcErrors.area
                          ? 'border-danger-600'
                          : 'border-border-strong'
                      )}
                    >
                      <option value="">
                        {t('serviceJobsModule.createModal.selectAreaPlaceholder')}
                      </option>
                      {DHAKA_AREAS.map((area) => (
                        <option key={area} value={area}>
                          {getLocalizedDhakaArea(area, t)}
                        </option>
                      ))}
                    </select>
                    {qcErrors.area && (
                      <p className="mt-1 text-xs font-medium text-danger-text">
                        {qcErrors.area}
                      </p>
                    )}
                  </div>

                  <Input
                    label={t('serviceJobsModule.createModal.addressLabel')}
                    placeholder={t(
                      'serviceJobsModule.createModal.addressPlaceholder'
                    )}
                    required
                    value={qcAddress}
                    onChange={(e) => {
                      setQcAddress(e.target.value);
                      if (qcErrors.address) {
                        setQcErrors((p) => ({ ...p, address: undefined }));
                      }
                    }}
                    error={qcErrors.address}
                  />
                </div>

                {quickCustomerError && (
                  <p className="text-xs font-medium text-danger-text">
                    {quickCustomerError}
                  </p>
                )}

                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={quickCustomerSaving}
                    onClick={() => setShowQuickCustomer(false)}
                  >
                    {t('common.cancel')}
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={quickCustomerSaving}
                    onClick={handleSaveQuickCustomer}
                  >
                    {quickCustomerSaving
                      ? t('serviceJobsModule.live.quickAddingCustomer')
                      : t('serviceJobsModule.createModal.saveSelectCustomerButton')}
                  </Button>
                </div>
              </div>
            )}
          </section>

          {/* 2. Appliance Selection + Inline Quick Add */}
          <section className="space-y-3 rounded-xl border border-border-default bg-canvas p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="job-appliance-select"
                className="text-[13px] font-semibold text-text-primary"
              >
                {t('serviceJobsModule.createModal.stepApplianceLabel')}{' '}
                <span className="text-danger-600" aria-hidden="true">
                  *
                </span>
              </label>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!selectedCustomer}
                leftIcon={
                  showQuickAppliance ? (
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Tv className="h-3.5 w-3.5" aria-hidden="true" />
                  )
                }
                onClick={handleOpenQuickAppliance}
              >
                {showQuickAppliance
                  ? t('serviceJobsModule.createModal.closeQuickAdd')
                  : t('serviceJobsModule.createModal.quickAddApplianceButton')}
              </Button>
            </div>

            <div>
              <select
                id="job-appliance-select"
                required
                disabled={!selectedCustomer}
                value={values.applianceId}
                onChange={(event) => {
                  const nextId = event.target.value;
                  setValues((prev) => ({ ...prev, applianceId: nextId }));
                  if (errors.applianceId) {
                    setErrors((prev) => ({ ...prev, applianceId: undefined }));
                  }
                }}
                aria-invalid={Boolean(errors.applianceId) || undefined}
                aria-describedby={
                  errors.applianceId ? 'job-appliance-error' : undefined
                }
                className={cn(
                  selectBaseClasses,
                  !selectedCustomer && 'bg-subtle opacity-75 cursor-not-allowed',
                  errors.applianceId
                    ? 'border-danger-600 focus:border-danger-600 focus:ring-danger-600/15'
                    : 'border-border-strong focus:border-primary-600 focus:ring-primary-600/15'
                )}
              >
                <option value="">
                  {!selectedCustomer
                    ? t('serviceJobsModule.createModal.selectCustomerFirst')
                    : customerAppliances.length === 0
                      ? t('serviceJobsModule.createModal.noAppliancesPrompt')
                      : t('serviceJobsModule.createModal.selectAppliancePlaceholder')}
                </option>
                {customerAppliances.map((app) => (
                  <option key={app.id} value={app.id}>
                    {app.applianceCode} ·{' '}
                    {getApplianceTypeLabel(app.applianceType, t)} — {app.brand}{' '}
                    {app.model}
                    {app.serialNumber ? ` (SN: ${app.serialNumber})` : ''}
                  </option>
                ))}
              </select>
              {errors.applianceId && (
                <p
                  id="job-appliance-error"
                  className="mt-1.5 text-xs font-medium text-danger-text"
                >
                  {errors.applianceId}
                </p>
              )}
              {selectedCustomer && (
                <p className="mt-1 text-[11px] text-text-muted">
                  {t('serviceJobsModule.createModal.onlyCustomerAppliancesHint', {
                    name: selectedCustomer.name,
                  })}
                </p>
              )}
            </div>

            {showQuickAppliance && selectedCustomer && (
              <div className="space-y-3 rounded-lg border border-primary-600/25 bg-surface p-3.5">
                <p className="text-xs font-semibold text-primary-800">
                  {t('serviceJobsModule.createModal.quickAddApplianceTitle', {
                    name: selectedCustomer.name,
                  })}
                </p>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="quick-appliance-type"
                      className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
                    >
                      {t('serviceJobsModule.createModal.applianceTypeLabel')}{' '}
                      <span className="text-danger-600">*</span>
                    </label>
                    <select
                      id="quick-appliance-type"
                      value={qaType}
                      onChange={(e) => {
                        setQaType(e.target.value as ApplianceType | '');
                        if (qaErrors.applianceType) {
                          setQaErrors((p) => ({
                            ...p,
                            applianceType: undefined,
                          }));
                        }
                      }}
                      className={cn(
                        selectBaseClasses,
                        qaErrors.applianceType
                          ? 'border-danger-600'
                          : 'border-border-strong'
                      )}
                    >
                      <option value="">
                        {t('serviceJobsModule.createModal.selectTypePlaceholder')}
                      </option>
                      {APPLIANCE_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {getApplianceTypeLabel(opt.value, t)}
                        </option>
                      ))}
                    </select>
                    {qaErrors.applianceType && (
                      <p className="mt-1 text-xs font-medium text-danger-text">
                        {qaErrors.applianceType}
                      </p>
                    )}
                  </div>

                  <Input
                    label={t('serviceJobsModule.createModal.serialNumberLabel')}
                    placeholder={t(
                      'serviceJobsModule.createModal.serialOptionalPlaceholder'
                    )}
                    value={qaSerial}
                    onChange={(e) => setQaSerial(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    label={t('serviceJobsModule.createModal.brandLabel')}
                    placeholder={t(
                      'serviceJobsModule.createModal.brandPlaceholder'
                    )}
                    required
                    value={qaBrand}
                    onChange={(e) => {
                      setQaBrand(e.target.value);
                      if (qaErrors.brand) {
                        setQaErrors((p) => ({ ...p, brand: undefined }));
                      }
                    }}
                    error={qaErrors.brand}
                  />

                  <Input
                    label={t('serviceJobsModule.createModal.modelLabel')}
                    placeholder={t(
                      'serviceJobsModule.createModal.modelPlaceholder'
                    )}
                    required
                    value={qaModel}
                    onChange={(e) => {
                      setQaModel(e.target.value);
                      if (qaErrors.model) {
                        setQaErrors((p) => ({ ...p, model: undefined }));
                      }
                    }}
                    error={qaErrors.model}
                  />
                </div>

                <Input
                  label={t('serviceJobsModule.createModal.installAddressLabel')}
                  required
                  value={qaAddress}
                  onChange={(e) => {
                    setQaAddress(e.target.value);
                    if (qaErrors.installationAddress) {
                      setQaErrors((p) => ({
                        ...p,
                        installationAddress: undefined,
                      }));
                    }
                  }}
                  error={qaErrors.installationAddress}
                />

                {quickApplianceError && (
                  <p className="text-xs font-medium text-danger-text">
                    {quickApplianceError}
                  </p>
                )}

                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={quickApplianceSaving}
                    onClick={() => setShowQuickAppliance(false)}
                  >
                    {t('common.cancel')}
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={quickApplianceSaving}
                    onClick={handleSaveQuickAppliance}
                  >
                    {quickApplianceSaving
                      ? t('serviceJobsModule.live.quickAddingAppliance')
                      : t('serviceJobsModule.createModal.saveSelectApplianceButton')}
                  </Button>
                </div>
              </div>
            )}
          </section>

          {/* 3. Service Details & Schedule */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="job-service-type"
                className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
              >
                {t('serviceJobsModule.createModal.serviceTypeLabel')}
              </label>
              <select
                id="job-service-type"
                value={values.serviceType}
                onChange={(event) =>
                  setValues((prev) => ({
                    ...prev,
                    serviceType: event.target.value as ServiceTypeOption,
                  }))
                }
                className={cn(selectBaseClasses, 'border-border-strong')}
              >
                {SERVICE_TYPE_OPTIONS.map((type) => (
                  <option key={type} value={type}>
                    {getServiceTypeLabel(type, t)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="job-priority-select"
                className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
              >
                {t('serviceJobsModule.createModal.priorityLabel')}
              </label>
              <select
                id="job-priority-select"
                value={values.priority}
                onChange={(event) =>
                  setValues((prev) => ({
                    ...prev,
                    priority: event.target.value as JobPriority,
                  }))
                }
                className={cn(selectBaseClasses, 'border-border-strong')}
              >
                <option value="Normal">
                  {getJobPriorityLabel('Normal', t)}
                </option>
                <option value="Urgent">
                  {getJobPriorityLabel('Urgent', t)}
                </option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="job-issue-summary"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('serviceJobsModule.createModal.issueLabel')}{' '}
              <span className="text-danger-600" aria-hidden="true">
                *
              </span>
            </label>
            <textarea
              id="job-issue-summary"
              rows={3}
              required
              placeholder={t('serviceJobsModule.createModal.issuePlaceholder')}
              value={values.issueSummary}
              onChange={(event) => {
                setValues((prev) => ({
                  ...prev,
                  issueSummary: event.target.value,
                }));
                if (errors.issueSummary) {
                  setErrors((prev) => ({ ...prev, issueSummary: undefined }));
                }
              }}
              aria-invalid={Boolean(errors.issueSummary) || undefined}
              className={cn(
                'w-full rounded-lg border bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted transition-all duration-150 focus:outline-none focus:ring-3',
                errors.issueSummary
                  ? 'border-danger-600 focus:border-danger-600 focus:ring-danger-600/15'
                  : 'border-border-strong focus:border-primary-600 focus:ring-primary-600/15'
              )}
            />
            {errors.issueSummary && (
              <p className="mt-1.5 text-xs font-medium text-danger-text">
                {errors.issueSummary}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              label={t('serviceJobsModule.createModal.scheduledDateLabel')}
              type="date"
              required
              value={values.scheduledDate}
              onChange={(event) => {
                setValues((prev) => ({
                  ...prev,
                  scheduledDate: event.target.value,
                }));
                if (errors.scheduledDate) {
                  setErrors((prev) => ({ ...prev, scheduledDate: undefined }));
                }
              }}
              error={errors.scheduledDate}
            />

            <Input
              label={t('serviceJobsModule.createModal.scheduledTimeLabel')}
              type="time"
              value={values.scheduledTime}
              onChange={(event) =>
                setValues((prev) => ({
                  ...prev,
                  scheduledTime: event.target.value,
                }))
              }
              helperText={t(
                'serviceJobsModule.createModal.optionalVisitTimeHelper'
              )}
            />

            {isLiveMode ? (
              <div className="flex items-start gap-2 rounded-lg border border-border-default bg-canvas px-3 py-2.5 text-xs leading-5 text-text-secondary">
                <Info
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-text-muted"
                  aria-hidden="true"
                />
                <span>{t('serviceJobsModule.live.billHandledLaterHint')}</span>
              </div>
            ) : (
              <Input
                label={t('serviceJobsModule.createModal.estimatedChargeLabel')}
                type="text"
              inputMode="numeric"
                min={0}
                leftAddon="৳"
                placeholder="0"
                value={values.estimatedCharge}
                onChange={(event) => {
                  setValues((prev) => ({
                    ...prev,
                    estimatedCharge: event.target.value,
                  }));
                  if (errors.estimatedCharge) {
                    setErrors((prev) => ({
                      ...prev,
                      estimatedCharge: undefined,
                    }));
                  }
                }}
                error={errors.estimatedCharge}
                helperText={
                  !errors.estimatedCharge
                    ? t('serviceJobsModule.createModal.optionalQuoteHelper')
                    : undefined
                }
              />
            )}
          </div>

          {/* 4. Technician Assignment */}
          <section className="space-y-3 rounded-xl border border-border-default bg-canvas p-4">
            <div className="flex items-center justify-between">
              <p className="text-[13px] font-semibold text-text-primary">
                {t('serviceJobsModule.createModal.techAssignmentHeading')}{' '}
                <span className="font-normal text-text-muted">
                  {t('serviceJobsModule.createModal.optionalTag')}
                </span>
              </p>
              <Badge
                variant={values.primaryTechnicianId ? 'info' : 'warning'}
                dot
              >
                {t('serviceJobsModule.createModal.initialStatusLabel', {
                  status: getServiceJobStatusLabel(
                    values.primaryTechnicianId ? 'Assigned' : 'Pending',
                    t
                  ),
                })}
              </Badge>
            </div>

            <div>
              <label
                htmlFor="job-primary-tech-select"
                className="mb-1.5 block text-xs font-medium text-text-primary"
              >
                {t('serviceJobsModule.createModal.primaryTechLabel')}
              </label>
              <select
                id="job-primary-tech-select"
                value={values.primaryTechnicianId}
                onChange={(event) => handlePrimaryTechChange(event.target.value)}
                className={cn(
                  selectBaseClasses,
                  errors.primaryTechnicianId
                    ? 'border-danger-600'
                    : 'border-border-strong'
                )}
              >
                <option value="">
                  {t('serviceJobsModule.createModal.unassignedPendingOption')}
                </option>
                {technicians.map((tech) => {
                  const isSuspended = tech.accountStatus === 'Suspended';
                  return (
                    <option key={tech.id} value={tech.id} disabled={isSuspended}>
                      {tech.name} ·{' '}
                      {tech.specializations
                        .map((sp) => formatLocalizedSpecialty(sp, t))
                        .join(', ')}{' '}
                      (
                      {isSuspended
                        ? t('common.suspended')
                        : getTechnicianAvailabilityLabel(tech.availability, t)}
                      )
                    </option>
                  );
                })}
              </select>
              {errors.primaryTechnicianId && (
                <p className="mt-1 text-xs font-medium text-danger-text">
                  {errors.primaryTechnicianId}
                </p>
              )}
            </div>

            {values.primaryTechnicianId && (
              <div>
                <p className="mb-1.5 text-xs font-medium text-text-primary">
                  {t('serviceJobsModule.createModal.supportingTechLabel')}{' '}
                  <span className="font-normal text-text-muted">
                    {t('serviceJobsModule.createModal.supportingNotesOnlyTag')}
                  </span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {technicians
                    .filter(
                      (tech) =>
                        tech.id !== values.primaryTechnicianId &&
                        tech.accountStatus !== 'Suspended'
                    )
                    .map((tech) => {
                      const checked = values.supportingTechnicianIds.includes(
                        tech.id
                      );
                      return (
                        <button
                          key={tech.id}
                          type="button"
                          onClick={() => handleToggleSupportingTech(tech.id)}
                          aria-pressed={checked}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                            checked
                              ? 'border-primary-600 bg-primary-50 text-primary-800'
                              : 'border-border-default bg-surface text-text-secondary hover:bg-subtle'
                          )}
                        >
                          <Plus
                            className={cn(
                              'h-3 w-3 transition-transform',
                              checked && 'rotate-45'
                            )}
                            aria-hidden="true"
                          />
                          {tech.name}
                        </button>
                      );
                    })}
                </div>
              </div>
            )}
          </section>

          <div>
            <label
              htmlFor="job-notes-input"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('serviceJobsModule.createModal.notesLabel')}{' '}
              <span className="font-normal text-text-muted">
                {t('serviceJobsModule.createModal.optionalTag')}
              </span>
            </label>
            <textarea
              id="job-notes-input"
              rows={2}
              placeholder={t('serviceJobsModule.createModal.notesPlaceholder')}
              value={values.notes}
              onChange={(event) =>
                setValues((prev) => ({ ...prev, notes: event.target.value }))
              }
              className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted transition-all duration-150 focus:border-primary-600 focus:outline-none focus:ring-3 focus:ring-primary-600/15"
            />
          </div>
        </ModalBody>
      </form>
    </Modal>
  );
}
