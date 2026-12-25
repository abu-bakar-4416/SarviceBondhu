import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Info, Lock, Plus } from 'lucide-react';
import { useI18n } from '../../../i18n';
import { Button, Input, Modal, ModalBody } from '../../../components/ui';
import { cn } from '../../../utils/cn';
import { getApplianceTypeLabel } from '../../appliances/utils/applianceL10n';
import { normalizeBdPhone } from '../../customers';
import { DHAKA_AREAS } from '../../customers/data/mockCustomersData';
import { getLocalizedDhakaArea } from '../../customers/utils/customerL10n';
import {
  formatBdPhoneDisplay,
  isValidBdMobile,
} from '../../customers/utils/phone';
import type { ApplianceCategory } from '../../dashboard';
import { TECHNICIAN_SPECIALIZATION_OPTIONS } from '../../technicians/utils/technicianHelpers';
import type {
  ShopStaffMember,
  StaffFormValues,
} from '../types/settings.types';
import { getShopUserRoleLabel } from '../utils/settingsL10n';

export interface LiveStaffInvitePayload {
  inviteeName: string;
  mobileNumber: string;
  targetRole: 'manager' | 'technician';
  canCollectPayment: boolean;
  specializations: ApplianceCategory[];
}

export interface StaffUserFormModalProps {
  open: boolean;
  onClose: () => void;
  existingUsers: ShopStaffMember[];
  editingUser?: ShopStaffMember | null;
  onSubmitStaff: (values: StaffFormValues, editingUser?: ShopStaffMember | null) => void;
  isLiveMode?: boolean;
  isSaving?: boolean;
  submitError?: string | null;
  onSubmitLiveInvite?: (payload: LiveStaffInvitePayload) => Promise<void>;
}

type FormErrors = Partial<Record<keyof StaffFormValues, string>>;

function getInitialValues(user?: ShopStaffMember | null): StaffFormValues {
  if (user) {
    return {
      name: user.name,
      phone: user.phone,
      role: user.role === 'Manager' ? 'Manager' : 'Technician',
      area: user.area,
      specializations: user.specializations ?? ['AC'],
      canCollectPayment: Boolean(user.canCollectPayment),
      notes: user.notes ?? '',
    };
  }

  return {
    name: '',
    phone: '',
    role: 'Technician',
    area: '',
    specializations: ['AC'],
    canCollectPayment: false,
    notes: '',
  };
}

const selectClasses =
  'h-10 w-full rounded-lg border border-border-strong bg-surface px-3 text-sm text-text-primary transition-all duration-150 focus:border-primary-600 focus:outline-none focus:ring-3 focus:ring-primary-600/15';

export function StaffUserFormModal({
  open,
  onClose,
  existingUsers,
  editingUser = null,
  onSubmitStaff,
  isLiveMode = false,
  isSaving = false,
  submitError = null,
  onSubmitLiveInvite,
}: StaffUserFormModalProps) {
  const { t } = useI18n();
  const isEditing = Boolean(editingUser);
  const isOwnerEdit = editingUser?.role === 'Owner';
  const [values, setValues] = useState<StaffFormValues>(() =>
    getInitialValues(editingUser)
  );
  const [errors, setErrors] = useState<FormErrors>({});

  useEffect(() => {
    if (!open) return;
    setValues(getInitialValues(editingUser));
    setErrors({});
  }, [open, editingUser]);

  const isTechRole = !isOwnerEdit && values.role === 'Technician';

  const validate = (formValues: StaffFormValues): FormErrors => {
    const nextErrors: FormErrors = {};

    if (formValues.name.trim().length < 2) {
      nextErrors.name = t('settingsModule.staffModal.validation.nameMin');
    }

    if (!formValues.phone.trim()) {
      nextErrors.phone = t(
        'settingsModule.staffModal.validation.phoneRequired'
      );
    } else if (!isValidBdMobile(formValues.phone)) {
      nextErrors.phone = t('settingsModule.staffModal.validation.phoneInvalid');
    } else {
      const normalized = normalizeBdPhone(formValues.phone);
      const duplicate = existingUsers.find(
        (u) =>
          u.id !== editingUser?.id && normalizeBdPhone(u.phone) === normalized
      );
      if (duplicate) {
        nextErrors.phone = t(
          'settingsModule.staffModal.validation.phoneDuplicate',
          {
            name: duplicate.name,
            role: getShopUserRoleLabel(duplicate.role, t),
          }
        );
      }
    }

    if (!isLiveMode && formValues.area.trim().length < 2) {
      nextErrors.area = t('settingsModule.staffModal.validation.areaMin');
    }

    if (isTechRole && formValues.specializations.length === 0) {
      nextErrors.specializations = t(
        'settingsModule.staffModal.validation.specializationsMin'
      );
    }

    return nextErrors;
  };

  const handleToggleSpec = (spec: ApplianceCategory) => {
    const exists = values.specializations.includes(spec);
    const nextSpecs = exists
      ? values.specializations.filter((s) => s !== spec)
      : [...values.specializations, spec];
    const updated = { ...values, specializations: nextSpecs };
    setValues(updated);
    if (errors.specializations) {
      setErrors((prev) => ({
        ...prev,
        specializations: validate(updated).specializations,
      }));
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;

    const validationErrors = validate(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    if (isLiveMode && onSubmitLiveInvite) {
      await onSubmitLiveInvite({
        inviteeName: values.name.trim(),
        mobileNumber: formatBdPhoneDisplay(values.phone),
        targetRole: values.role === 'Manager' ? 'manager' : 'technician',
        canCollectPayment:
          values.role === 'Technician' ? values.canCollectPayment : false,
        specializations:
          values.role === 'Technician' ? values.specializations : [],
      });
      onClose();
      return;
    }

    onSubmitStaff(
      {
        ...values,
        name: values.name.trim(),
        phone: formatBdPhoneDisplay(values.phone),
        area: values.area.trim(),
        notes: values.notes.trim(),
      },
      editingUser
    );
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={isSaving ? () => {} : onClose}
      title={
        isEditing
          ? t('settingsModule.staffModal.editTitlePattern', {
              code: editingUser?.userCode ?? '',
            })
          : t('settingsModule.staffModal.addTitle')
      }
      description={
        isEditing
          ? t('settingsModule.staffModal.editDescription')
          : t('settingsModule.staffModal.addDescription')
      }
      size="md"
      footer={
        <>
          <Button variant="secondary" disabled={isSaving} onClick={onClose}>
            {t('settingsModule.staffModal.cancelButton')}
          </Button>
          <Button
            type="submit"
            form="staff-user-demo-form"
            variant="primary"
            disabled={isSaving}
          >
            {isSaving
              ? t('settingsModule.live.inviteSaving')
              : isEditing
                ? t('settingsModule.staffModal.saveChangesButton')
                : t('settingsModule.staffModal.addButton')}
          </Button>
        </>
      }
    >
      <form id="staff-user-demo-form" onSubmit={handleSubmit} noValidate>
        <ModalBody>
          {!isLiveMode && (
            <div className="flex items-start gap-2.5 rounded-lg border border-info-border bg-info-bg px-3.5 py-2.5 text-xs leading-5 text-info-text">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                <strong>{t('settingsModule.staffModal.demoModePrefix')}</strong>{' '}
                {t('settingsModule.staffModal.demoModeBody')}
              </span>
            </div>
          )}

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs text-danger-text"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{submitError}</span>
            </div>
          )}

          <Input
            label={t('settingsModule.staffModal.fullNameLabel')}
            placeholder={t('settingsModule.staffModal.fullNamePlaceholder')}
            required
            value={values.name}
            onChange={(e) => {
              const updated = { ...values, name: e.target.value };
              setValues(updated);
              if (errors.name) {
                setErrors((p) => ({ ...p, name: validate(updated).name }));
              }
            }}
            error={errors.name}
          />

          <Input
            label={t('settingsModule.staffModal.mobileLabel')}
            type="tel"
            leftAddon="+88"
            placeholder={t('settingsModule.staffModal.mobilePlaceholder')}
            required
            value={values.phone}
            onChange={(e) => {
              const updated = { ...values, phone: e.target.value };
              setValues(updated);
              if (errors.phone) {
                setErrors((p) => ({ ...p, phone: validate(updated).phone }));
              }
            }}
            error={errors.phone}
            helperText={
              !errors.phone
                ? t('settingsModule.staffModal.mobileHelper')
                : undefined
            }
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="staff-role-select"
                className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
              >
                {t('settingsModule.staffModal.roleLabel')}
              </label>
              {isEditing ? (
                <div className="flex h-10 items-center justify-between rounded-lg border border-border-default bg-subtle px-3 text-sm font-medium text-text-secondary">
                  <span>
                    {editingUser ? getShopUserRoleLabel(editingUser.role, t) : ''}
                  </span>
                  <Lock className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
                </div>
              ) : (
                <select
                  id="staff-role-select"
                  value={values.role}
                  onChange={(e) =>
                    setValues((prev) => ({
                      ...prev,
                      role: e.target.value as Exclude<'Manager' | 'Technician', never>,
                    }))
                  }
                  className={selectClasses}
                >
                  <option value="Manager">
                    {getShopUserRoleLabel('Manager', t)}
                  </option>
                  <option value="Technician">
                    {getShopUserRoleLabel('Technician', t)}
                  </option>
                </select>
              )}
              <p className="mt-1 text-[11px] text-text-muted">
                {isEditing
                  ? t('settingsModule.staffModal.roleLockedHint')
                  : t('settingsModule.staffModal.roleInviteHint')}
              </p>
            </div>

            {!isLiveMode && (
              <div>
                <label
                  htmlFor="staff-area-input"
                  className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
                >
                  {t('settingsModule.staffModal.workingAreaLabel')}{' '}
                  <span className="text-danger-600">*</span>
                </label>
                <input
                  id="staff-area-input"
                  list="staff-dhaka-areas"
                  placeholder={t(
                    'settingsModule.staffModal.workingAreaPlaceholder'
                  )}
                  required
                  value={values.area}
                  onChange={(e) => {
                    const updated = { ...values, area: e.target.value };
                    setValues(updated);
                    if (errors.area) {
                      setErrors((p) => ({ ...p, area: validate(updated).area }));
                    }
                  }}
                  className={cn(
                    selectClasses,
                    errors.area && 'border-danger-600'
                  )}
                />
                <datalist id="staff-dhaka-areas">
                  {DHAKA_AREAS.map((area) => (
                    <option
                      key={area}
                      value={area}
                      label={getLocalizedDhakaArea(area, t)}
                    />
                  ))}
                </datalist>
                {errors.area && (
                  <p className="mt-1 text-xs font-medium text-danger-text">
                    {errors.area}
                  </p>
                )}
              </div>
            )}
          </div>

          {isTechRole && (
            <>
              <div>
                <p className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary">
                  {t('settingsModule.staffModal.specializationsLabel')}{' '}
                  <span className="text-danger-600">*</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {TECHNICIAN_SPECIALIZATION_OPTIONS.map((spec) => {
                    const selected = values.specializations.includes(spec);
                    return (
                      <button
                        key={spec}
                        type="button"
                        onClick={() => handleToggleSpec(spec)}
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
                        {getApplianceTypeLabel(spec, t)}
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

              <label className="flex items-start gap-2.5 rounded-lg border border-border-default bg-canvas p-3 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={values.canCollectPayment}
                  onChange={(e) =>
                    setValues((prev) => ({
                      ...prev,
                      canCollectPayment: e.target.checked,
                    }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-border-strong text-primary-600 focus:ring-primary-600"
                />
                <div>
                  <span className="font-semibold text-text-primary">
                    {t('settingsModule.staffModal.allowPaymentLabel')}
                  </span>
                  <p className="mt-0.5 text-text-muted">
                    {t('settingsModule.staffModal.allowPaymentHelper')}
                  </p>
                </div>
              </label>
            </>
          )}

          {!isLiveMode && (
            <div>
              <label
                htmlFor="staff-notes-input"
                className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
              >
                {t('settingsModule.staffModal.notesLabel')}{' '}
                <span className="font-normal text-text-muted">
                  {t('settingsModule.staffModal.optionalTag')}
                </span>
              </label>
              <textarea
                id="staff-notes-input"
                rows={2}
                placeholder={t('settingsModule.staffModal.notesPlaceholder')}
                value={values.notes}
                onChange={(e) =>
                  setValues((prev) => ({ ...prev, notes: e.target.value }))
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
