import { useMemo, useState, type FormEvent } from 'react';
import { AlertCircle, AlertTriangle, Info } from 'lucide-react';
import { Button, Input, Modal, ModalBody } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import { cn } from '../../../utils/cn';
import { resolveCustomersErrorMessage } from '../services/customersApi';
import type { CustomerRecord, NewCustomerFormValues } from '../types/customer.types';
import {
  getCustomerStatusLabel,
  getLocalizedDhakaArea,
} from '../utils/customerL10n';
import {
  formatBdPhoneDisplay,
  isValidBdMobile,
  normalizeBdPhone,
} from '../utils/phone';

export interface AddCustomerModalProps {
  open: boolean;
  onClose: () => void;
  areas: string[];
  existingCustomers: CustomerRecord[];
  onAddCustomer: (values: NewCustomerFormValues) => void | Promise<void>;
  onViewExistingCustomer: (customer: CustomerRecord) => void;
  isLiveMode?: boolean;
  isSubmitting?: boolean;
  submitError?: string | null;
  onClearSubmitError?: () => void;
}

type FormErrors = Partial<Record<keyof NewCustomerFormValues, string>>;

const INITIAL_VALUES: NewCustomerFormValues = {
  name: '',
  phone: '',
  alternativePhone: '',
  area: '',
  address: '',
  notes: '',
};

export function AddCustomerModal({
  open,
  onClose,
  areas,
  existingCustomers,
  onAddCustomer,
  onViewExistingCustomer,
  isLiveMode = false,
  isSubmitting = false,
  submitError = null,
  onClearSubmitError,
}: AddCustomerModalProps) {
  const { t, formatPhone } = useI18n();
  const [values, setValues] = useState<NewCustomerFormValues>(INITIAL_VALUES);
  const [errors, setErrors] = useState<FormErrors>({});
  const [localSubmitting, setLocalSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const busy = isSubmitting || localSubmitting;
  const activeError = submitError || localError;

  const duplicateCustomer = useMemo(() => {
    const normalizedInput = normalizeBdPhone(values.phone);
    if (normalizedInput.length < 11) return null;

    return (
      existingCustomers.find((customer) => {
        const primaryMatch =
          normalizeBdPhone(customer.phone) === normalizedInput;
        const altMatch =
          Boolean(customer.alternativePhone) &&
          normalizeBdPhone(customer.alternativePhone ?? '') === normalizedInput;
        return primaryMatch || altMatch;
      }) ?? null
    );
  }, [existingCustomers, values.phone]);

  const resetAndClose = () => {
    if (busy) return;
    setValues(INITIAL_VALUES);
    setErrors({});
    setLocalError(null);
    onClearSubmitError?.();
    onClose();
  };

  const validate = (formValues: NewCustomerFormValues): FormErrors => {
    const nextErrors: FormErrors = {};

    if (formValues.name.trim().length < 2) {
      nextErrors.name = t('customers.addModal.validation.nameMin');
    }

    if (!formValues.phone.trim()) {
      nextErrors.phone = t('customers.addModal.validation.phoneRequired');
    } else if (!isValidBdMobile(formValues.phone)) {
      nextErrors.phone = t('customers.addModal.validation.phoneInvalid');
    }

    if (
      formValues.alternativePhone.trim() &&
      !isValidBdMobile(formValues.alternativePhone)
    ) {
      nextErrors.alternativePhone = t(
        'customers.addModal.validation.altPhoneInvalid'
      );
    }

    if (!formValues.area.trim()) {
      nextErrors.area = t('customers.addModal.validation.areaRequired');
    }

    if (formValues.address.trim().length < 5) {
      nextErrors.address = t('customers.addModal.validation.addressMin');
    }

    return nextErrors;
  };

  const handleFieldChange = (
    field: keyof NewCustomerFormValues,
    value: string
  ) => {
    if (localError) setLocalError(null);
    if (submitError) onClearSubmitError?.();
    const updated = { ...values, [field]: value };
    setValues(updated);
    if (errors[field]) {
      const revalidated = validate(updated);
      setErrors((prev) => ({ ...prev, [field]: revalidated[field] }));
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;

    const validationErrors = validate(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    const payload: NewCustomerFormValues = {
      name: values.name.trim(),
      phone: formatBdPhoneDisplay(values.phone),
      alternativePhone: values.alternativePhone.trim()
        ? formatBdPhoneDisplay(values.alternativePhone)
        : '',
      area: values.area.trim(),
      address: values.address.trim(),
      notes: values.notes.trim(),
    };

    if (!isLiveMode) {
      onAddCustomer(payload);
      setValues(INITIAL_VALUES);
      setErrors({});
      setLocalError(null);
      onClose();
      return;
    }

    setLocalSubmitting(true);
    setLocalError(null);
    onClearSubmitError?.();
    try {
      await onAddCustomer(payload);
      setValues(INITIAL_VALUES);
      setErrors({});
      onClose();
    } catch (err) {
      setLocalError(resolveCustomersErrorMessage(err, t));
    } finally {
      setLocalSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={resetAndClose}
      closeOnBackdrop={!busy}
      title={t('customers.addModal.title')}
      description={t('customers.addModal.description')}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={resetAndClose} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button
            type="submit"
            form="add-customer-demo-form"
            variant="primary"
            disabled={busy}
          >
            {busy
              ? t('customers.live.savingButton')
              : t('customers.addModal.submitButton')}
          </Button>
        </>
      }
    >
      <form id="add-customer-demo-form" onSubmit={handleSubmit} noValidate>
        <ModalBody>
          {isLiveMode ? (
            <div className="flex items-start gap-2.5 rounded-lg border border-success-border bg-success-bg px-3.5 py-2.5 text-xs leading-5 text-success-text">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                <strong>{t('customers.live.liveBannerPrefix')}</strong>{' '}
                {t('customers.live.liveBannerText')}
              </span>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-lg border border-info-border bg-info-bg px-3.5 py-2.5 text-xs leading-5 text-info-text">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                <strong>{t('customers.addModal.demoBannerPrefix')}</strong>{' '}
                {t('customers.addModal.demoBannerText')}
              </span>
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

          <Input
            label={t('customers.addModal.nameLabel')}
            placeholder={t('customers.addModal.namePlaceholder')}
            required
            value={values.name}
            onChange={(event) => handleFieldChange('name', event.target.value)}
            error={errors.name}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label={t('customers.addModal.phoneLabel')}
              type="tel"
              leftAddon="+88"
              placeholder={t('customers.addModal.phonePlaceholder')}
              required
              value={values.phone}
              onChange={(event) =>
                handleFieldChange('phone', event.target.value)
              }
              error={errors.phone}
              helperText={
                !errors.phone
                  ? t('customers.addModal.phoneHelper')
                  : undefined
              }
            />

            <Input
              label={t('customers.addModal.altPhoneLabel')}
              type="tel"
              leftAddon="+88"
              placeholder={t('customers.addModal.altPhonePlaceholder')}
              value={values.alternativePhone}
              onChange={(event) =>
                handleFieldChange('alternativePhone', event.target.value)
              }
              error={errors.alternativePhone}
            />
          </div>

          {duplicateCustomer && (
            <div
              role="alert"
              className="flex flex-col gap-2 rounded-lg border border-warning-border bg-warning-bg px-3.5 py-2.5 text-xs leading-5 text-warning-text sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {t('customers.addModal.duplicateAlert', {
                    name: duplicateCustomer.name,
                    code: duplicateCustomer.customerCode,
                    status: getCustomerStatusLabel(duplicateCustomer.status, t),
                    phone: formatPhone(duplicateCustomer.phone),
                  })}
                </span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                className="shrink-0 self-start sm:self-center"
                onClick={() => {
                  resetAndClose();
                  onViewExistingCustomer(duplicateCustomer);
                }}
              >
                {t('customers.addModal.viewExistingButton')}
              </Button>
            </div>
          )}

          <div>
            <label
              htmlFor="new-customer-area"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('customers.addModal.areaLabel')}
              <span className="ml-0.5 text-danger-600" aria-hidden="true">
                *
              </span>
            </label>
            <select
              id="new-customer-area"
              required
              value={values.area}
              onChange={(event) => handleFieldChange('area', event.target.value)}
              aria-invalid={Boolean(errors.area) || undefined}
              className={cn(
                'h-10 w-full rounded-lg border bg-surface px-3 text-sm text-text-primary transition-all duration-150 focus:outline-none focus:ring-3',
                errors.area
                  ? 'border-danger-600 focus:border-danger-600 focus:ring-danger-600/15'
                  : 'border-border-strong focus:border-primary-600 focus:ring-primary-600/15'
              )}
            >
              <option value="">{t('customers.addModal.areaPlaceholder')}</option>
              {areas.map((area) => (
                <option key={area} value={area}>
                  {getLocalizedDhakaArea(area, t)}
                </option>
              ))}
            </select>
            {errors.area && (
              <p className="mt-1.5 text-xs font-medium text-danger-text">
                {errors.area}
              </p>
            )}
          </div>

          <Input
            label={t('customers.addModal.addressLabel')}
            placeholder={t('customers.addModal.addressPlaceholder')}
            required
            value={values.address}
            onChange={(event) =>
              handleFieldChange('address', event.target.value)
            }
            error={errors.address}
          />

          <div>
            <label
              htmlFor="new-customer-notes"
              className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
            >
              {t('customers.addModal.notesLabel')}{' '}
              <span className="font-normal text-text-muted">
                {t('customers.addModal.notesOptional')}
              </span>
            </label>
            <textarea
              id="new-customer-notes"
              rows={3}
              placeholder={t('customers.addModal.notesPlaceholder')}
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
