import { ArrowRight, BriefcaseBusiness, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useI18n } from '../../../i18n';
import { cn } from '../../../utils/cn';
import type { ServiceJobRecord } from '../../service-jobs/types/serviceJob.types';
import type { ApplianceRecord, ApplianceType } from '../types/appliance.types';
import { APPLIANCE_CATEGORY_DEFINITIONS } from '../utils/applianceCategories';
import { getApplianceAttentionStatus, getApplianceWarrantyStatus } from '../utils/applianceHelpers';
import { getApplianceTypeLabel } from '../utils/applianceL10n';

export interface ApplianceCategorySectionsProps {
  appliances: ApplianceRecord[];
  serviceJobs?: ServiceJobRecord[];
  selectedType: ApplianceType | 'All';
  onSelectCategory: (type: ApplianceType | 'All') => void;
  onViewCategoryJobs?: (type: ApplianceType) => void;
  /** Optional heading override (e.g. Dashboard “আমার সার্ভিসসমূহ” main section). */
  heading?: string;
  subheading?: string;
  headingId?: string;
}

export function ApplianceCategorySections({
  appliances,
  serviceJobs = [],
  selectedType,
  onSelectCategory,
  onViewCategoryJobs,
  heading,
  subheading,
  headingId = 'appliance-category-heading',
}: ApplianceCategorySectionsProps) {
  const { t, formatNumber } = useI18n();
  const applianceTypeById = new Map(appliances.map((item) => [item.id, item.applianceType]));

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id={headingId} className="text-lg font-semibold text-text-primary">
            {heading ?? t('appliancesModule.categories.title')}
          </h2>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-text-secondary">
            {subheading ?? t('appliancesModule.categories.subtitle')}
          </p>
        </div>
        {selectedType !== 'All' && (
          <button
            type="button"
            onClick={() => onSelectCategory('All')}
            className="min-h-10 rounded-xl border border-border-default bg-surface px-3.5 text-sm font-medium text-primary-700 shadow-sm transition hover:-translate-y-0.5 hover:border-primary-100 hover:shadow-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            {t('appliancesModule.categories.viewAll')}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {APPLIANCE_CATEGORY_DEFINITIONS.map((category, index) => {
          const categoryAppliances = appliances.filter(
            (item) => item.applianceType === category.type
          );
          const categoryJobs = serviceJobs.filter(
            (job) => applianceTypeById.get(job.applianceId) === category.type
          );
          const activeJobs = categoryJobs.filter(
            (job) => job.status !== 'Completed' && job.status !== 'Cancelled'
          ).length;
          const attentionCount = categoryAppliances.filter(
            (item) => getApplianceAttentionStatus(item) === 'Needs Attention'
          ).length;
          const underWarranty = categoryAppliances.filter(
            (item) => getApplianceWarrantyStatus(item) === 'Under Warranty'
          ).length;
          const isSelected = selectedType === category.type;
          const Icon = category.icon;
          const label = getApplianceTypeLabel(category.type, t);

          return (
            <article
              key={category.type}
              id={`appliance-category-${category.slug}`}
              className={cn(
                'sb-rise-in group relative overflow-hidden rounded-3xl border border-border-default/90 bg-surface p-4 shadow-card transition duration-300 hover:-translate-y-1 hover:border-primary-100 sm:p-5',
                category.glowClassName,
                isSelected && cn('ring-2', category.selectedClassName)
              )}
              style={{ animationDelay: `${Math.min(index, 5) * 45}ms` }}
              aria-current={isSelected ? 'true' : undefined}
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary-500 via-accent-500 to-primary-600 opacity-80" aria-hidden="true" />
              <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-primary-50/80 blur-2xl transition duration-300 group-hover:scale-125" aria-hidden="true" />
              <div className="relative">
                <div className="flex items-start justify-between gap-3">
                  <span className={cn('flex h-12 w-12 items-center justify-center rounded-2xl ring-1 transition duration-300 group-hover:scale-105', category.iconClassName)} aria-hidden="true">
                    <Icon className="h-6 w-6 stroke-[1.7]" />
                  </span>
                  <span className="rounded-full border border-border-default bg-canvas/80 px-2.5 py-1 text-xs font-semibold text-text-secondary tabular-nums">
                    {t('appliancesModule.categories.applianceCount', {
                      count: formatNumber(categoryAppliances.length),
                    })}
                  </span>
                </div>

                <h3 className="mt-4 text-base font-semibold text-text-primary">{label}</h3>
                <p className="mt-1 min-h-10 text-sm leading-5 text-text-secondary">
                  {t(category.descriptionKey)}
                </p>

                <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-2xl border border-border-default/70 bg-canvas/80 px-2 py-2.5">
                    <dt className="flex items-center justify-center gap-1 text-[11px] font-medium text-text-muted">
                      <BriefcaseBusiness className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('appliancesModule.categories.activeJobs')}
                    </dt>
                    <dd className="mt-1 text-base font-bold text-text-primary tabular-nums">{formatNumber(activeJobs)}</dd>
                  </div>
                  <div className="rounded-2xl border border-border-default/70 bg-canvas/80 px-2 py-2.5">
                    <dt className="flex items-center justify-center gap-1 text-[11px] font-medium text-text-muted">
                      <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('appliancesModule.categories.attention')}
                    </dt>
                    <dd className="mt-1 text-base font-bold text-text-primary tabular-nums">{formatNumber(attentionCount)}</dd>
                  </div>
                  <div className="rounded-2xl border border-border-default/70 bg-canvas/80 px-2 py-2.5">
                    <dt className="flex items-center justify-center gap-1 text-[11px] font-medium text-text-muted">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('appliancesModule.categories.warranty')}
                    </dt>
                    <dd className="mt-1 text-base font-bold text-text-primary tabular-nums">{formatNumber(underWarranty)}</dd>
                  </div>
                </dl>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectCategory(category.type)}
                    aria-pressed={isSelected}
                    className={cn(
                      'inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600',
                      // Solid primary in both modes: a pale tint button
                      // disappears on dark card surfaces.
                      'bg-gradient-to-br from-primary-600 to-primary-800 text-white shadow-[0_10px_24px_-12px_rgba(29,99,216,0.8)] hover:from-primary-500 hover:to-primary-700'
                    )}
                  >
                    {isSelected
                      ? t('appliancesModule.categories.selected')
                      : t('appliancesModule.categories.viewAppliances')}
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                  </button>
                  {onViewCategoryJobs && (
                    <button
                      type="button"
                      onClick={() => onViewCategoryJobs(category.type)}
                      className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-border-strong bg-surface px-3 text-sm font-semibold text-text-primary shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
                    >
                      {t('appliancesModule.categories.viewJobs')}
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
