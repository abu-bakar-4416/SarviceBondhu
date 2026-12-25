import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Info,
  Lock,
  RotateCcw,
} from 'lucide-react';
import { useI18n } from '../../../i18n';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Input,
} from '../../../components/ui';
import { cn } from '../../../utils/cn';
import { DHAKA_AREAS } from '../../customers/data/mockCustomersData';
import { getLocalizedDhakaArea } from '../../customers/utils/customerL10n';
import {
  formatBdPhoneDisplay,
  isValidBdMobile,
} from '../../customers/utils/phone';
import type { BusinessProfileData } from '../types/settings.types';
import {
  getBusinessCityDisplayLabel,
  getShopStatusLabel,
  getSubscriptionPlanLabel,
} from '../utils/settingsL10n';

export interface BusinessProfileSectionProps {
  profile: BusinessProfileData;
  onSaveProfile: (updated: BusinessProfileData) => void | Promise<void>;
  isLiveMode?: boolean;
  canEdit?: boolean;
  isSaving?: boolean;
  saveError?: string | null;
  subscriptionStatus?: string;
}

type ProfileErrors = Partial<
  Record<'shopName' | 'phone' | 'area' | 'address' | 'cityLabel', string>
>;

export function BusinessProfileSection({
  profile,
  onSaveProfile,
  isLiveMode = false,
  canEdit = true,
  isSaving = false,
  saveError = null,
  subscriptionStatus,
}: BusinessProfileSectionProps) {
  const { t } = useI18n();
  const [values, setValues] = useState<BusinessProfileData>(profile);
  const [errors, setErrors] = useState<ProfileErrors>({});

  useEffect(() => {
    setValues(profile);
    setErrors({});
  }, [profile]);

  const isDirty = isLiveMode
    ? values.shopName !== profile.shopName ||
      values.phone !== profile.phone ||
      values.area !== profile.area ||
      values.address !== profile.address ||
      values.summaryNote !== profile.summaryNote
    : values.shopName !== profile.shopName ||
      values.cityLabel !== profile.cityLabel ||
      values.phone !== profile.phone ||
      values.email !== profile.email ||
      values.area !== profile.area ||
      values.address !== profile.address ||
      values.summaryNote !== profile.summaryNote;

  const validate = (formValues: BusinessProfileData): ProfileErrors => {
    const nextErrors: ProfileErrors = {};
    if (formValues.shopName.trim().length < 3) {
      nextErrors.shopName = t(
        'settingsModule.businessProfile.validation.shopNameMin'
      );
    }
    if (!formValues.phone.trim() || !isValidBdMobile(formValues.phone)) {
      nextErrors.phone = t(
        'settingsModule.businessProfile.validation.phoneInvalid'
      );
    }
    if (!isLiveMode && formValues.cityLabel.trim().length < 2) {
      nextErrors.cityLabel = t(
        'settingsModule.businessProfile.validation.cityLabelMin'
      );
    }
    if (!formValues.area.trim()) {
      nextErrors.area = t(
        'settingsModule.businessProfile.validation.areaRequired'
      );
    }
    if (formValues.address.trim().length < 5) {
      nextErrors.address = t(
        'settingsModule.businessProfile.validation.addressMin'
      );
    }
    return nextErrors;
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canEdit || isSaving) return;

    const validationErrors = validate(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    void onSaveProfile({
      ...values,
      shopName: values.shopName.trim(),
      cityLabel: values.cityLabel.trim(),
      phone: formatBdPhoneDisplay(values.phone),
      email: values.email.trim(),
      area: values.area.trim(),
      address: values.address.trim(),
      summaryNote: values.summaryNote.trim(),
    });
  };

  const hasCustomArea =
    Boolean(values.area.trim()) &&
    !DHAKA_AREAS.includes(values.area as (typeof DHAKA_AREAS)[number]);

  return (
    <div className="space-y-6">
      {/* Shop Context Summary Card */}
      <Card className="p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-800 text-white shadow-xs"
              aria-hidden="true"
            >
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-text-primary">
                  {profile.shopName}
                </h3>
                <Badge
                  variant={
                    profile.shopStatus === 'Active' ? 'success' : 'danger'
                  }
                  dot
                >
                  {getShopStatusLabel(profile.shopStatus, t)}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-text-secondary">
                {isLiveMode
                  ? `${profile.area ? `${getLocalizedDhakaArea(profile.area, t)} · ` : ''}${t(
                      'settingsModule.live.subscriptionPlanBadge',
                      {
                        plan: profile.subscriptionPlan,
                        status: subscriptionStatus ?? 'active',
                      }
                    )}`
                  : `${getBusinessCityDisplayLabel(profile.cityLabel, t)} · ${getSubscriptionPlanLabel(
                      profile.subscriptionPlan,
                      t
                    )}`}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-lg border border-success-border bg-success-bg px-3 py-1.5 text-xs font-medium text-success-text self-start sm:self-center">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {t('settingsModule.businessProfile.tenantActiveBadge')}
          </div>
        </div>
      </Card>

      {/* Editable Business Profile Form */}
      <Card padded={false}>
        <CardHeader>
          <CardTitle>
            {t('settingsModule.businessProfile.sectionTitle')}
          </CardTitle>
          <CardDescription>
            {t('settingsModule.businessProfile.sectionDescription')}
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit} noValidate>
          <CardContent className="space-y-4">
            {isLiveMode ? (
              <div
                className={cn(
                  'flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs leading-5',
                  canEdit
                    ? 'border-info-border bg-info-bg text-info-text'
                    : 'border-border-default bg-canvas text-text-secondary'
                )}
              >
                {canEdit ? (
                  <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {canEdit
                    ? t('settingsModule.live.businessOwnerBanner')
                    : t('settingsModule.live.businessReadOnlyBanner')}
                </span>
              </div>
            ) : (
              <div className="flex items-start gap-2.5 rounded-lg border border-info-border bg-info-bg px-3.5 py-2.5 text-xs leading-5 text-info-text">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  <strong>
                    {t('settingsModule.businessProfile.demoModePrefix')}
                  </strong>{' '}
                  {t('settingsModule.businessProfile.demoModeBody')}
                </span>
              </div>
            )}

            {saveError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs text-danger-text"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{saveError}</span>
              </div>
            )}

            <div className={cn('grid grid-cols-1 gap-4', !isLiveMode && 'sm:grid-cols-2')}>
              <Input
                label={t('settingsModule.businessProfile.shopNameLabel')}
                required
                disabled={!canEdit || isSaving}
                value={values.shopName}
                onChange={(e) => {
                  const updated = { ...values, shopName: e.target.value };
                  setValues(updated);
                  if (errors.shopName) {
                    setErrors((p) => ({
                      ...p,
                      shopName: validate(updated).shopName,
                    }));
                  }
                }}
                error={errors.shopName}
              />

              {!isLiveMode && (
                <Input
                  label={t('settingsModule.businessProfile.cityLabel')}
                  required
                  value={values.cityLabel}
                  onChange={(e) => {
                    const updated = { ...values, cityLabel: e.target.value };
                    setValues(updated);
                    if (errors.cityLabel) {
                      setErrors((p) => ({
                        ...p,
                        cityLabel: validate(updated).cityLabel,
                      }));
                    }
                  }}
                  error={errors.cityLabel}
                />
              )}
            </div>

            <div className={cn('grid grid-cols-1 gap-4', !isLiveMode && 'sm:grid-cols-2')}>
              <Input
                label={t('settingsModule.businessProfile.phoneLabel')}
                type="tel"
                leftAddon="+88"
                required
                disabled={!canEdit || isSaving}
                value={values.phone}
                onChange={(e) => {
                  const updated = { ...values, phone: e.target.value };
                  setValues(updated);
                  if (errors.phone) {
                    setErrors((p) => ({ ...p, phone: validate(updated).phone }));
                  }
                }}
                error={errors.phone}
              />

              {!isLiveMode && (
                <Input
                  label={t('settingsModule.businessProfile.emailLabel')}
                  type="email"
                  placeholder={t(
                    'settingsModule.businessProfile.emailPlaceholder'
                  )}
                  value={values.email}
                  onChange={(e) =>
                    setValues((prev) => ({ ...prev, email: e.target.value }))
                  }
                  helperText={t('settingsModule.businessProfile.emailHelper')}
                />
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="business-area-select"
                  className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
                >
                  {t('settingsModule.businessProfile.areaLabel')}{' '}
                  <span className="text-danger-600">*</span>
                </label>
                <select
                  id="business-area-select"
                  disabled={!canEdit || isSaving}
                  value={values.area}
                  onChange={(e) => {
                    const updated = { ...values, area: e.target.value };
                    setValues(updated);
                    if (errors.area) {
                      setErrors((p) => ({ ...p, area: validate(updated).area }));
                    }
                  }}
                  className={cn(
                    'h-10 w-full rounded-lg border bg-surface px-3 text-sm text-text-primary transition-all duration-150 focus:outline-none focus:ring-3',
                    (!canEdit || isSaving) && 'bg-subtle opacity-75 cursor-not-allowed',
                    errors.area
                      ? 'border-danger-600'
                      : 'border-border-strong focus:border-primary-600 focus:ring-primary-600/15'
                  )}
                >
                  <option value="">
                    {t('settingsModule.businessProfile.areaSelectPlaceholder')}
                  </option>
                  {hasCustomArea && (
                    <option value={values.area}>{values.area}</option>
                  )}
                  {DHAKA_AREAS.map((area) => (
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

              <div className="sm:col-span-2">
                <Input
                  label={t('settingsModule.businessProfile.addressLabel')}
                  required
                  disabled={!canEdit || isSaving}
                  value={values.address}
                  onChange={(e) => {
                    const updated = { ...values, address: e.target.value };
                    setValues(updated);
                    if (errors.address) {
                      setErrors((p) => ({
                        ...p,
                        address: validate(updated).address,
                      }));
                    }
                  }}
                  error={errors.address}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="business-summary-note"
                className="mb-1.5 block text-[13px] font-medium leading-5 text-text-primary"
              >
                {isLiveMode
                  ? t('settingsModule.live.invoiceFooterLabel')
                  : t('settingsModule.businessProfile.summaryNoteLabel')}
              </label>
              <textarea
                id="business-summary-note"
                rows={2}
                disabled={!canEdit || isSaving}
                value={values.summaryNote}
                onChange={(e) =>
                  setValues((prev) => ({
                    ...prev,
                    summaryNote: e.target.value,
                  }))
                }
                className={cn(
                  'w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-text-primary transition-all duration-150 focus:border-primary-600 focus:outline-none focus:ring-3 focus:ring-primary-600/15',
                  (!canEdit || isSaving) && 'bg-subtle opacity-75 cursor-not-allowed'
                )}
              />
              {isLiveMode && (
                <p className="mt-1 text-xs text-text-muted">
                  {t('settingsModule.live.invoiceFooterHelper')}
                </p>
              )}
            </div>
          </CardContent>

          {canEdit && (
            <CardFooter>
              {isDirty && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isSaving}
                  leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => {
                    setValues(profile);
                    setErrors({});
                  }}
                >
                  {t('settingsModule.businessProfile.resetButton')}
                </Button>
              )}
              <Button
                type="submit"
                variant="primary"
                disabled={!isDirty || isSaving}
              >
                {isSaving
                  ? t('settingsModule.live.savingBusiness')
                  : t('settingsModule.businessProfile.saveButton')}
              </Button>
            </CardFooter>
          )}
        </form>
      </Card>
    </div>
  );
}
