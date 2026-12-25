import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Info, Plus } from 'lucide-react';
import { Button, Input, Modal, ModalBody } from '../../../components/ui';
import { useI18n } from '../../../i18n';
import type { DbMemberRole } from '../../../types/database.types';
import { cn } from '../../../utils/cn';
import { normalizeBdPhone } from '../../customers';
import { DHAKA_AREAS } from '../../customers/data/mockCustomersData';
import { getLocalizedDhakaArea } from '../../customers/utils/customerL10n';
import {
  formatBdPhoneDisplay,
  isValidBdMobile,
} from '../../customers/utils/phone';
import type { ApplianceCategory, TechnicianAvailability } from '../../dashboard';
import type { InviteStaffPayload } from '../services/techniciansApi';
import type {
  TechnicianFormValues,
  TechnicianRecord,
} from '../types/technician.types';
import {
  TECHNICIAN_AVAILABILITY_OPTIONS,
  TECHNICIAN_SPECIALIZATION_OPTIONS,
} from '../utils/technicianHelpers';
import {
  getTechnicianAvailabilityStatusLabel,
  getTechnicianSpecializationLabel,
} from '../utils/technicianL10n';

export interface TechnicianFormModalProps {
  open: boolean;
  onClose: () => void;
  existingTechnicians: TechnicianRecord[];
  editingTechnician?: TechnicianRecord | null;
  onSubmitTechnician: (
    values: TechnicianFormValues,
    editingTechnicianId?: string
  ) => void;
  isLiveMode?: boolean;
  onSubmitLiveInvite?: (payload: InviteStaffPayload) => Promise<void>;
}

type FormErrors = Partial<Record<keyof TechnicianFormValues, string>>;

function getInitialValues(
  technician?: TechnicianRecord | null
): TechnicianFormValues {
  if (technician) {
    return {
      name: technician.name,
      phone: technician.phone,
      specializations: technician.specializations,
      availability: technician.availability,
      currentArea: technician.currentArea,
      canCollectPayment: technician.canCollectPayment,
      notes: technician.notes ?? '',
    };
  }

  return {
    name: '',
    phone: '',
    specializations: ['AC'],
    availability: 'Available',
    currentArea: '',
    canCollectPayment: false,
    notes: '',
  };
}

const selectClasses =
  'h-10 w-full rounded-lg border border-border-strong bg-surface px-3 text-sm text-text-primary transition-all duration-150 focus:border-primary-600 focus:outline-none focus:ring-3 focus:ring-primary-600/15';

export function TechnicianFormModal({
  open,
  onClose,
  existingTechnicians,
  editingTechnician = null,
  onSubmitTechnician,
  isLiveMode = false,
  onSubmitLiveInvite,
}: TechnicianFormModalProps) {
  const { t } = useI18n();
  const isEditing = Boolean(editingTechnician);
  const [values, setValues] = useState<TechnicianFormValues>(() =>
    getInitialValues(editingTechnician)
  );
  const [targetRole, setTargetRole] =
    useState<Exclude<DbMemberRole, 'owner'>>('technician');
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setValues(getInitialValues(editingTechnician));
    setTargetRole('technician');
    setErrors({});
    setSaving(false);
    setSubmitError(null);
  }, [open, editingTechnician]);

  const isTechRole = !isLiveMode || targetRole === 'technician';

  const validate = (formValues: TechnicianFormValues): FormErrors => {
    const nextErrors: FormErrors = {};

    if (formValues.name.trim().length < 2) {
      nextErrors.name = t('techniciansModule.formModal.validation.nameRequired');
    }

    if (!formValues.phone.trim()) {
      nextErrors.phone = t('techniciansModule.formModal.validation.phoneRequired');
    } else if (!isValidBdMobile(formValues.phone)) {
      nextErrors.phone = t('techniciansModule.formModal.validation.phoneInvalid');
    } else {
      const normalized = normalizeBdPhone(formValues.phone);
      const duplicate = existingTechnicians.find(
        (tech) =>
          tech.id !== editingTechnician?.id &&
          normalizeBdPhone(tech.phone) === normalized
      );
      if (duplicate) {
        nextErrors.phone = t(
          'techniciansModule.formModal.validation.phoneDuplicate',
          {
            name: duplicate.name,
            code: duplicate.technicianCode,
          }
        );
      }
    }

    if (isTechRole && formValues.specializations.length === 0) {
      nextErrors.specializations = t(
        'techniciansModule.formModal.validation.specializationsRequired'
      );
    }

    if (!isLiveMode && formValues.currentArea.trim().length < 2) {
      nextErrors.currentArea = t(
        'techniciansModule.formModal.validation.workingAreaRequired'
      );
    }

    return nextErrors;
  };

  const handleToggleSpecialization = (spec: ApplianceCategory) => {
    const exists = values.specializations.includes(spec);
    const updatedSpecs = exists
      ? values.specializations.filter((item) => item !== spec)
      : [...values.specializations, spec];

    const updated = { ...values, specializations: updatedSpecs };
    setValues(updated);
    if (errors.specializations) {
      const revalidated = validate(updated);
      setErrors((prev) => ({
        ...prev,
        specializations: revalidated.specializations,
      }));
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const validationErrors = validate(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    if (isLiveMode && onSubmitLiveInvite) {
      setSaving(true);
      setSubmitError(null);
      try {
        await onSubmitLiveInvite({
          name: values.name.trim(),
          mobileNumber: normalizeBdPhone(values.phone),
          targetRole,
          canCollectPayment:
            targetRole === 'technician' ? values.canCollectPayment : false,
          specializations:
            targetRole === 'technician' ? values.specializations : [],
          expiresHours: 48,
        });
        onClose();
      } catch (err) {
        setSubmitError(
          err instanceof Error
            ? err.message
            : t('techniciansModule.live.errors.generic')
        );
      } finally {
        setSaving(false);
      }
      return;
    }

    onSubmitTechnician(
      {
        name: values.name.trim(),
        phone: formatBdPhoneDisplay(values.phone),
        specializations: values.specializations,
        availability: values.availability,
        currentArea: values.currentArea.trim(),
        canCollectPayment: values.canCollectPayment,
        notes: values.notes.trim(),
      },
      editingTechnician?.id
    );

    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={
        isLiveMode
          ? t('techniciansModule.live.inviteModalTitle')
          : isEditing
            ? t('techniciansModule.formModal.editTitle', {
                code: editingTechnician?.technicianCode ?? '',
              })
            : t('techniciansModule.formModal.addTitle')
      }
      description={
        isLiveMode
          ? t('techniciansModule.live.inviteModalDescription')
          : isEditing
            ? t('techniciansModule.formModal.editDescription')
            : t('techniciansModule.formModal.addDescription')
      }
      size="md"
      footer={
        <>
          <Button variant="secondary" disabled={saving} onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            type="submit"
            form="technician-demo-form"
            variant="primary"
            disabled={saving}
          >
            {isLiveMode
              ? saving
                ? t('techniciansModule.live.inviting')
                : t('techniciansModule.live.submitInviteButton')
              : isEditing
                ? t('techniciansModule.formModal.saveButton')
                : t('techniciansModule.formModal.addButton')}
          </Button>
        </>
      }
    >
      <form id="technician-demo-form" onSubmit={handleSubmit} noValidate>
        <ModalBody>
          <div className="flex items-start gap-2.5 rounded-lg border border-info-border bg-info-bg px-3.5 py-2.5 text-xs leading-5 text-info-text">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {isLiveMode ? (
              <span>{t('techniciansModule.live.inviteBanner')}</span>
            ) : (
              <span>
                <strong>{t('techniciansModule.formModal.demoModeStrong')}</strong>{' '}
                {t('techniciansModule.formModal.demoWarning')}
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

          {isLiveMode && (
            <div>
              <label
                htmlFor="live-staff-role-select"
                className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
              >
                {t('techniciansModule.live.roleLabel')}
              </label>
              <select
                id="live-staff-role-select"
                value={targetRole}
                onChange={(event) => {
                  const nextRole = event.target.value as Exclude<
                    DbMemberRole,
                    'owner'
                  >;
                  setTargetRole(nextRole);
                  if (nextRole === 'manager') {
                    setValues((prev) => ({ ...prev, canCollectPayment: false }));
                  }
                }}
                className={selectClasses}
              >
                <option value="technician">
                  {t('techniciansModule.live.roleOptions.technician')}
                </option>
                <option value="manager">
                  {t('techniciansModule.live.roleOptions.manager')}
                </option>
              </select>
              <p className="mt-1 text-[11px] text-text-muted">
                {t('techniciansModule.live.roleLockedHint')}
              </p>
            </div>
          )}

          <Input
            label={t('techniciansModule.formModal.nameLabel')}
            placeholder={t('techniciansModule.formModal.namePlaceholder')}
            required
            value={values.name}
            onChange={(event) => {
              const updated = { ...values, name: event.target.value };
              setValues(updated);
              if (errors.name) {
                setErrors((prev) => ({
                  ...prev,
                  name: validate(updated).name,
                }));
              }
            }}
            error={errors.name}
          />

          <Input
            label={t('techniciansModule.formModal.phoneLabel')}
            type="tel"
            leftAddon="+88"
            placeholder={t('techniciansModule.formModal.phonePlaceholder')}
            required
            value={values.phone}
            onChange={(event) => {
              const updated = { ...values, phone: event.target.value };
              setValues(updated);
              if (errors.phone) {
                setErrors((prev) => ({
                  ...prev,
                  phone: validate(updated).phone,
                }));
              }
            }}
            error={errors.phone}
            helperText={
              !errors.phone
                ? t('techniciansModule.formModal.phoneHelper')
                : undefined
            }
          />

          {isTechRole && (
            <div>
              <p className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary">
                {t('techniciansModule.formModal.specializationsLabel')}{' '}
                <span className="text-danger-600" aria-hidden="true">
                  *
                </span>
              </p>
              <div className="flex flex-wrap gap-2">
                {TECHNICIAN_SPECIALIZATION_OPTIONS.map((spec) => {
                  const selected = values.specializations.includes(spec);
                  return (
                    <button
                      key={spec}
                      type="button"
                      onClick={() => handleToggleSpecialization(spec)}
                      aria-pressed={selected}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                        selected
                          ? 'border-primary-600 bg-primary-50 text-primary-800'
                          : 'border-border-default bg-surface text-text-secondary hover:bg-subtle'
                      )}
                    >
                      <Plus
                        className={cn(
                          'h-3 w-3 transition-transform',
                          selected && 'rotate-45'
                        )}
                        aria-hidden="true"
                      />
                      {getTechnicianSpecializationLabel(spec, t)}
                    </button>
                  );
                })}
              </div>
              {errors.specializations && (
                <p className="mt-1.5 text-xs font-medium text-danger-text">
                  {errors.specializations}
                </p>
              )}
            </div>
          )}

          {!isLiveMode && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="technician-availability-select"
                  className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
                >
                  {t('techniciansModule.formModal.availabilityLabel')}
                </label>
                <select
                  id="technician-availability-select"
                  value={values.availability}
                  onChange={(event) =>
                    setValues((prev) => ({
                      ...prev,
                      availability: event.target.value as TechnicianAvailability,
                    }))
                  }
                  className={selectClasses}
                >
                  {TECHNICIAN_AVAILABILITY_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {getTechnicianAvailabilityStatusLabel(opt, t)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="technician-area-input"
                  className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
                >
                  {t('techniciansModule.formModal.workingAreaLabel')}{' '}
                  <span className="text-danger-600" aria-hidden="true">
                    *
                  </span>
                </label>
                <input
                  id="technician-area-input"
                  list="dhaka-working-areas"
                  placeholder={t(
                    'techniciansModule.formModal.workingAreaPlaceholder'
                  )}
                  required
                  value={values.currentArea}
                  onChange={(event) => {
                    const updated = { ...values, currentArea: event.target.value };
                    setValues(updated);
                    if (errors.currentArea) {
                      setErrors((prev) => ({
                        ...prev,
                        currentArea: validate(updated).currentArea,
                      }));
                    }
                  }}
                  aria-invalid={Boolean(errors.currentArea) || undefined}
                  className={cn(
                    selectClasses,
                    errors.currentArea && 'border-danger-600'
                  )}
                />
                <datalist id="dhaka-working-areas">
                  {DHAKA_AREAS.map((area) => (
                    <option key={area} value={getLocalizedDhakaArea(area, t)} />
                  ))}
                </datalist>
                {errors.currentArea && (
                  <p className="mt-1.5 text-xs font-medium text-danger-text">
                    {errors.currentArea}
                  </p>
                )}
              </div>
            </div>
          )}

          {isTechRole && (
            <label className="flex items-start gap-2.5 rounded-lg border border-border-default bg-canvas p-3 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={values.canCollectPayment}
                onChange={(event) =>
                  setValues((prev) => ({
                    ...prev,
                    canCollectPayment: event.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 rounded border-border-strong text-primary-600 focus:ring-primary-600"
              />
              <div>
                <span className="font-semibold text-text-primary">
                  {t('techniciansModule.formModal.paymentCheckboxTitle')}
                </span>
                <p className="mt-0.5 text-text-muted">
                  {t('techniciansModule.formModal.paymentCheckboxHelp')}
                </p>
              </div>
            </label>
          )}

          {!isLiveMode && (
            <div>
              <label
                htmlFor="technician-notes-input"
                className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
              >
                {t('techniciansModule.formModal.notesLabel')}{' '}
                <span className="font-normal text-text-muted">
                  {t('techniciansModule.formModal.optionalTag')}
                </span>
              </label>
              <textarea
                id="technician-notes-input"
                rows={2}
                placeholder={t('techniciansModule.formModal.notesPlaceholder')}
                value={values.notes}
                onChange={(event) =>
                  setValues((prev) => ({ ...prev, notes: event.target.value }))
                }
                className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted transition-all duration-150 focus:border-primary-600 focus:outline-none focus:ring-3 focus:ring-primary-600/15"
              />
            </div>
          )}
        </ModalBody>
      </form>
    </Modal>
  );
}
