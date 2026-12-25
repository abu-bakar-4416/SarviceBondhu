import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Info } from 'lucide-react';
import { Button, Input, Modal, ModalBody } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { cn } from '../../../utils/cn';
import type { CustomerRecord } from '../../customers';
import { resolveAppliancesErrorMessage } from '../services/appliancesApi';
import type {
  ApplianceFormValues,
  ApplianceRecord,
  ApplianceType,
} from '../types/appliance.types';
import {
  APPLIANCE_TYPE_OPTIONS,
  DEMO_REFERENCE_DATE,
} from '../utils/applianceHelpers';
import {
  getApplianceAreaLabel,
  getApplianceTypeLabel,
} from '../utils/applianceL10n';

export interface ApplianceFormModalProps {
  open: boolean;
  onClose: () => void;
  customers: CustomerRecord[];
  editingAppliance?: ApplianceRecord | null;
  onSubmitAppliance: (
    values: ApplianceFormValues,
    editingApplianceId?: string
  ) => void | Promise<void>;
  isLiveMode?: boolean;
  isSubmitting?: boolean;
  submitError?: string | null;
  onClearSubmitError?: () => void;
  referenceDate?: string;
}

type FormErrors = Partial<Record<keyof ApplianceFormValues, string>>;

function getInitialValues(
  appliance?: ApplianceRecord | null,
  defaultDate = DEMO_REFERENCE_DATE
): ApplianceFormValues {
  if (appliance) {
    return {
      customerId: appliance.customerId,
      applianceType: appliance.applianceType,
      brand: appliance.brand,
      model: appliance.model,
      serialNumber: appliance.serialNumber ?? '',
      purchaseDate: appliance.purchaseDate || appliance.installationDate || defaultDate,
      installationDate: appliance.installationDate || defaultDate,
      warrantyStartDate: appliance.warrantyStartDate ?? '',
      warrantyExpiryDate: appliance.warrantyExpiryDate ?? '',
      installationAddress: appliance.installationAddress,
      notes: appliance.notes ?? '',
    };
  }

  return {
    customerId: '',
    applianceType: '',
    brand: '',
    model: '',
    serialNumber: '',
    purchaseDate: defaultDate,
    installationDate: defaultDate,
    warrantyStartDate: defaultDate,
    warrantyExpiryDate: '',
    installationAddress: '',
    notes: '',
  };
}

const selectBaseClasses =
  'h-10 w-full rounded-lg border bg-surface px-3 text-sm text-text-primary transition-all duration-150 focus:outline-none focus:ring-3';

export function ApplianceFormModal({
  open,
  onClose,
  customers,
  editingAppliance = null,
  onSubmitAppliance,
  isLiveMode = false,
  isSubmitting = false,
  submitError = null,
  onClearSubmitError,
  referenceDate = DEMO_REFERENCE_DATE,
}: ApplianceFormModalProps) {
  const { t, formatPhone } = useI18n();
  const isEditing = Boolean(editingAppliance);
  const transferLockedByJobs =
    isLiveMode && isEditing && (editingAppliance?.serviceHistory.length ?? 0) > 0;
  const [values, setValues] = useState<ApplianceFormValues>(() =>
    getInitialValues(editingAppliance, referenceDate)
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [addressTouched, setAddressTouched] = useState(false);
  const [localSubmitting, setLocalSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const busy = isSubmitting || localSubmitting;
  const activeError = submitError || localError;

  useEffect(() => {
    if (!open) return;
    setValues(getInitialValues(editingAppliance, referenceDate));
    setErrors({});
    setLocalError(null);
    setAddressTouched(Boolean(editingAppliance));
  }, [open, editingAppliance, referenceDate]);

  const validate = (formValues: ApplianceFormValues): FormErrors => {
    const nextErrors: FormErrors = {};
    const selectedCustomer = customers.find(
      (c) => c.id === formValues.customerId
    );

    if (!formValues.customerId) {
      nextErrors.customerId = t('appliancesModule.formModal.validation.customerRequired');
    } else if (!isEditing && selectedCustomer?.status === 'Archived') {
      nextErrors.customerId = t(
        'appliancesModule.formModal.validation.archivedCustomer'
      );
    }

    if (!formValues.applianceType) {
      nextErrors.applianceType = t('appliancesModule.formModal.validation.typeRequired');
    }

    if (formValues.brand.trim().length < 2) {
      nextErrors.brand = t('appliancesModule.formModal.validation.brandRequired');
    }

    if (formValues.model.trim().length < 2) {
      nextErrors.model = t('appliancesModule.formModal.validation.modelRequired');
    }

    if (!formValues.purchaseDate) {
      nextErrors.purchaseDate = t('appliancesModule.formModal.validation.purchaseRequired');
    } else if (formValues.purchaseDate > referenceDate) {
      nextErrors.purchaseDate = t('appliancesModule.formModal.validation.purchaseFuture');
    }

    if (!formValues.installationDate) {
      nextErrors.installationDate = t('appliancesModule.formModal.validation.installRequired');
    } else if (
      formValues.purchaseDate &&
      formValues.installationDate < formValues.purchaseDate
    ) {
      nextErrors.installationDate = t(
        'appliancesModule.formModal.validation.installBeforePurchase'
      );
    }

    if (
      formValues.warrantyStartDate &&
      formValues.purchaseDate &&
      formValues.warrantyStartDate < formValues.purchaseDate
    ) {
      nextErrors.warrantyStartDate = t(
        'appliancesModule.formModal.validation.warrantyStartBeforePurchase'
      );
    }

    if (formValues.warrantyExpiryDate) {
      if (!formValues.warrantyStartDate) {
        nextErrors.warrantyStartDate = t(
          'appliancesModule.formModal.validation.warrantyExpiryMissingStart'
        );
      } else if (formValues.warrantyExpiryDate < formValues.warrantyStartDate) {
        nextErrors.warrantyExpiryDate = t(
          'appliancesModule.formModal.validation.warrantyExpiryBeforeStart'
        );
      }
    }

    if (formValues.installationAddress.trim().length < 5) {
      nextErrors.installationAddress = t(
        'appliancesModule.formModal.validation.addressRequired'
      );
    }

    return nextErrors;
  };

  const handleFieldChange = (
    field: keyof ApplianceFormValues,
    value: string
  ) => {
    if (localError) setLocalError(null);
    if (submitError) onClearSubmitError?.();
    const updated: ApplianceFormValues = { ...values, [field]: value };

    if (field === 'customerId' && !isEditing && !addressTouched) {
      const matchedCustomer = customers.find((c) => c.id === value);
      if (matchedCustomer) {
        updated.installationAddress = `${matchedCustomer.address}, ${getApplianceAreaLabel(
          matchedCustomer.area,
          t
        )}, ${t('customers.dhakaCityLabel')}`;
      }
    }

    if (field === 'installationAddress') {
      setAddressTouched(true);
    }

    setValues(updated);

    if (Object.keys(errors).length > 0) {
      const revalidated = validate(updated);
      setErrors((prev) => ({
        ...prev,
        [field]: revalidated[field],
        ...(field === 'purchaseDate'
          ? {
              installationDate: revalidated.installationDate,
              warrantyStartDate: revalidated.warrantyStartDate,
            }
          : {}),
        ...(field === 'warrantyStartDate' || field === 'warrantyExpiryDate'
          ? {
              warrantyStartDate: revalidated.warrantyStartDate,
              warrantyExpiryDate: revalidated.warrantyExpiryDate,
            }
          : {}),
      }));
    }
  };

  const handleCloseSafely = () => {
    if (busy) return;
    setLocalError(null);
    onClearSubmitError?.();
    onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;

    const validationErrors = validate(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    const payload: ApplianceFormValues = {
      customerId: values.customerId,
      applianceType: values.applianceType as ApplianceType,
      brand: values.brand.trim(),
      model: values.model.trim(),
      serialNumber: values.serialNumber.trim(),
      purchaseDate: values.purchaseDate,
      installationDate: values.installationDate,
      warrantyStartDate: values.warrantyStartDate,
      warrantyExpiryDate: values.warrantyExpiryDate,
      installationAddress: values.installationAddress.trim(),
      notes: values.notes.trim(),
    };

    if (!isLiveMode) {
      onSubmitAppliance(payload, editingAppliance?.id);
      onClose();
      return;
    }

    setLocalSubmitting(true);
    setLocalError(null);
    onClearSubmitError?.();
    try {
      await onSubmitAppliance(payload, editingAppliance?.id);
      onClose();
    } catch (err) {
      setLocalError(resolveAppliancesErrorMessage(err, t));
    } finally {
      setLocalSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleCloseSafely}
      closeOnBackdrop={!busy}
      title={
        isEditing
          ? t('appliancesModule.formModal.editTitle', {
              code: editingAppliance?.applianceCode ?? '',
            })
          : t('appliancesModule.formModal.addTitle')
      }
      description={
        isEditing
          ? t('appliancesModule.formModal.editSubtitle')
          : t('appliancesModule.formModal.addSubtitle')
      }
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={handleCloseSafely} disabled={busy}>
            {t('appliancesModule.formModal.cancelButton')}
          </Button>
          <Button
            type="submit"
            form="appliance-demo-form"
            variant="primary"
            disabled={busy}
          >
            {busy
              ? t('appliancesModule.live.savingButton')
              : isEditing
                ? t('appliancesModule.formModal.saveButton')
                : t('appliancesModule.formModal.submitButton')}
          </Button>
        </>
      }
    >
      <form id="appliance-demo-form" onSubmit={handleSubmit} noValidate>
        <ModalBody>
          {isLiveMode ? (
            <div className="flex items-start gap-2.5 rounded-lg border border-success-border bg-success-bg px-3.5 py-2.5 text-xs leading-5 text-success-text">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t('appliancesModule.live.liveBanner')}</span>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-lg border border-info-border bg-info-bg px-3.5 py-2.5 text-xs leading-5 text-info-text">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t('appliancesModule.formModal.demoWarning')}</span>
            </div>
          )}

          {activeError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs leading-5 text-danger-text"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{activeError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="appliance-customer-select"
                className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
              >
                {t('appliancesModule.formModal.customerLabel')}
                <span className="ml-0.5 text-danger-600" aria-hidden="true">
                  *
                </span>
              </label>
              <select
                id="appliance-customer-select"
                required
                disabled={transferLockedByJobs}
                value={values.customerId}
                onChange={(event) =>
                  handleFieldChange('customerId', event.target.value)
                }
                aria-invalid={Boolean(errors.customerId) || undefined}
                aria-describedby={
                  errors.customerId ? 'appliance-customer-error' : undefined
                }
                className={cn(
                  selectBaseClasses,
                  errors.customerId
                    ? 'border-danger-600 focus:border-danger-600 focus:ring-danger-600/15'
                    : 'border-border-strong focus:border-primary-600 focus:ring-primary-600/15'
                )}
              >
                <option value="">
                  {t('appliancesModule.formModal.selectCustomerPlaceholder')}
                </option>
                {customers.map((customer) => {
                  const isArchived = customer.status === 'Archived';
                  return (
                    <option
                      key={customer.id}
                      value={customer.id}
                      disabled={isArchived && !isEditing}
                    >
                      {customer.name} ({formatPhone(customer.phone)})
                      {isArchived
                        ? ` — ${t('appliancesModule.formModal.archivedSuffix')}`
                        : ''}
                    </option>
                  );
                })}
              </select>
              {transferLockedByJobs && !errors.customerId && (
                <p className="mt-1.5 text-xs text-text-muted">
                  {t('appliancesModule.live.transferHistoryHint')}
                </p>
              )}
              {errors.customerId && (
                <p
                  id="appliance-customer-error"
                  className="mt-1.5 text-xs font-medium text-danger-text"
                >
                  {errors.customerId}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="appliance-type-select"
                className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
              >
                {t('appliancesModule.formModal.typeLabel')}
                <span className="ml-0.5 text-danger-600" aria-hidden="true">
                  *
                </span>
              </label>
              <select
                id="appliance-type-select"
                required
                value={values.applianceType}
                onChange={(event) =>
                  handleFieldChange('applianceType', event.target.value)
                }
                aria-invalid={Boolean(errors.applianceType) || undefined}
                aria-describedby={
                  errors.applianceType ? 'appliance-type-error' : undefined
                }
                className={cn(
                  selectBaseClasses,
                  errors.applianceType
                    ? 'border-danger-600 focus:border-danger-600 focus:ring-danger-600/15'
                    : 'border-border-strong focus:border-primary-600 focus:ring-primary-600/15'
                )}
              >
                <option value="">
                  {t('appliancesModule.formModal.selectTypePlaceholder')}
                </option>
                {APPLIANCE_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {getApplianceTypeLabel(opt.value, t)}
                  </option>
                ))}
              </select>
              {errors.applianceType && (
                <p
                  id="appliance-type-error"
                  className="mt-1.5 text-xs font-medium text-danger-text"
                >
                  {errors.applianceType}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label={t('appliancesModule.formModal.brandLabel')}
              placeholder={t('appliancesModule.formModal.brandPlaceholder')}
              required
              value={values.brand}
              onChange={(event) => handleFieldChange('brand', event.target.value)}
              error={errors.brand}
            />

            <Input
              label={t('appliancesModule.formModal.modelLabel')}
              placeholder={t('appliancesModule.formModal.modelPlaceholder')}
              required
              value={values.model}
              onChange={(event) => handleFieldChange('model', event.target.value)}
              error={errors.model}
            />
          </div>

          <Input
            label={t('appliancesModule.formModal.serialLabel')}
            placeholder={t('appliancesModule.formModal.serialPlaceholder')}
            value={values.serialNumber}
            onChange={(event) =>
              handleFieldChange('serialNumber', event.target.value)
            }
            helperText={t('appliancesModule.formModal.serialHelper')}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label={t('appliancesModule.formModal.purchaseDateLabel')}
              type="date"
              max={referenceDate}
              required
              value={values.purchaseDate}
              onChange={(event) =>
                handleFieldChange('purchaseDate', event.target.value)
              }
              error={errors.purchaseDate}
            />

            <Input
              label={t('appliancesModule.formModal.installDateLabel')}
              type="date"
              min={values.purchaseDate || undefined}
              required
              value={values.installationDate}
              onChange={(event) =>
                handleFieldChange('installationDate', event.target.value)
              }
              error={errors.installationDate}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label={t('appliancesModule.formModal.warrantyStartLabel')}
              type="date"
              min={values.purchaseDate || undefined}
              value={values.warrantyStartDate}
              onChange={(event) =>
                handleFieldChange('warrantyStartDate', event.target.value)
              }
              error={errors.warrantyStartDate}
              helperText={
                !errors.warrantyStartDate
                  ? t('appliancesModule.formModal.warrantyStartHelper')
                  : undefined
              }
            />

            <Input
              label={t('appliancesModule.formModal.warrantyExpiryLabel')}
              type="date"
              min={values.warrantyStartDate || undefined}
              value={values.warrantyExpiryDate}
              onChange={(event) =>
                handleFieldChange('warrantyExpiryDate', event.target.value)
              }
              error={errors.warrantyExpiryDate}
              helperText={
                !errors.warrantyExpiryDate
                  ? t('appliancesModule.formModal.warrantyExpiryHelper')
                  : undefined
              }
            />
          </div>

          <Input
            label={t('appliancesModule.formModal.addressLabel')}
            placeholder={t('appliancesModule.formModal.addressPlaceholder')}
            required
            value={values.installationAddress}
            onChange={(event) =>
              handleFieldChange('installationAddress', event.target.value)
            }
            error={errors.installationAddress}
          />

          <div>
            <label
              htmlFor="appliance-notes-input"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('appliancesModule.formModal.notesLabel')}{' '}
              <span className="font-normal text-text-muted">
                {t('appliancesModule.formModal.optionalTag')}
              </span>
            </label>
            <textarea
              id="appliance-notes-input"
              rows={3}
              placeholder={t('appliancesModule.formModal.notesPlaceholder')}
              value={values.notes}
              onChange={(event) => handleFieldChange('notes', event.target.value)}
              className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted transition-all duration-150 focus:border-primary-600 focus:outline-none focus:ring-3 focus:ring-primary-600/15"
            />
          </div>
        </ModalBody>
      </form>
    </Modal>
  );
}
