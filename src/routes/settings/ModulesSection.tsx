import { useState } from 'react';
import { ar } from '../../i18n/ar';
import { mapErrorToArabic } from '../../lib/errors';
import { BUSINESS_TYPE_OPTIONS } from '../../lib/options';
import { fillTemplate } from '../../lib/template';
import { useUpdateTenantMutation, type Tenant } from '../../features/settings/api';
import {
  MODULE_KEYS,
  SALES_MODULES,
  moduleGroup,
  presetModules,
  sortModules,
  withModuleToggled,
  type ModuleKey,
} from '../../features/modules/types';
import { Button } from '../../components/ui/Button';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';

/**
 * نوع النشاط and the module switches.
 *
 * The business type picks the preset the database applies; the switches are the tenant's own
 * choice on top of it and are saved exactly as the reader leaves them. Changing the type
 * rewrites the switches on screen from the new preset before saving, because the database
 * would do the same thing and the reader should see it first.
 *
 * The section keeps no copy of what the database holds: the settings screen mounts it with a
 * key built from the saved row, so a save (or a change made in another tab) remounts it on
 * the stored values instead of leaving stale switches behind.
 */
export function ModulesSection({ tenant, canEdit }: { tenant: Tenant; canEdit: boolean }) {
  const { notify } = useToast();
  const updateTenant = useUpdateTenantMutation();
  const [businessType, setBusinessType] = useState<string>(tenant.business_type);
  const [modules, setModules] = useState<ModuleKey[]>(sortModules(tenant.enabled_modules));
  const [serverError, setServerError] = useState<string | null>(null);

  const savedModules = sortModules(tenant.enabled_modules);
  const typeChanged = businessType !== tenant.business_type;
  const modulesChanged =
    modules.length !== savedModules.length || modules.some((m, i) => m !== savedModules[i]);
  const dirty = typeChanged || modulesChanged;

  function chooseBusinessType(next: string) {
    setBusinessType(next);
    setModules(presetModules(next));
  }

  async function save() {
    setServerError(null);
    try {
      await updateTenant.mutateAsync({
        id: tenant.id,
        patch: { business_type: businessType, enabled_modules: modules },
      });
      notify(ar.modules.savedSuccess);
    } catch (error) {
      setServerError(mapErrorToArabic(error, 'save'));
    }
  }

  /**
   * The property switches are only part of this screen for a company that sells property, or
   * for one that already turned one of them on. A trading company used to see five switches
   * it never uses, all off, which reads as "the product is a property product and I am the
   * wrong customer". Choosing نوع النشاط = عقارات is what brings them back.
   */
  const showsRealEstate =
    businessType === 'real_estate' ||
    savedModules.some((module) => moduleGroup(module) === 'realEstate');

  const groups = [
    {
      key: 'sales' as const,
      label: ar.modules.groupSales,
      modules: MODULE_KEYS.filter((module) => moduleGroup(module) === 'sales'),
    },
    ...(showsRealEstate
      ? [
          {
            key: 'realEstate' as const,
            label: ar.modules.groupRealEstate,
            modules: MODULE_KEYS.filter((module) => moduleGroup(module) === 'realEstate'),
          },
        ]
      : []),
  ];

  return (
    <div className="crm-card animate-card-rise rounded-xl p-6 space-y-6">
      <div className="space-y-1">
        <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-600">
          {ar.modules.title}
        </h3>
        <p className="text-xs text-slate-500">{ar.modules.subtitle}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
        <SearchableSelect
          label={ar.modules.businessTypeLabel}
          value={businessType}
          disabled={!canEdit}
          onChange={chooseBusinessType}
          options={BUSINESS_TYPE_OPTIONS}
          placeholder={ar.modules.businessTypePlaceholder}
        />
        <p className="rounded-lg border border-blue-100 bg-blue-50/70 p-3 text-[11px] leading-relaxed text-blue-900 sm:mt-6">
          {ar.modules.presetNotice}
        </p>
      </div>

      {typeChanged ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800">
          {fillTemplate(ar.modules.presetApplied, {
            type: ar.businessTypes[businessType as keyof typeof ar.businessTypes] ?? businessType,
          })}
        </p>
      ) : null}

      <div className="space-y-5">
        {groups.map((group) => (
          <div key={group.key} className="space-y-2">
            <p className="text-[11px] font-semibold tracking-wide text-slate-400">{group.label}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {group.modules.map((module) => {
                const on = modules.includes(module);
                const label = ar.modules.names[module];
                return (
                  <button
                    key={module}
                    type="button"
                    aria-pressed={on}
                    aria-label={fillTemplate(ar.modules.toggleAria, { module: label })}
                    disabled={!canEdit}
                    onClick={() => setModules(withModuleToggled(modules, module))}
                    className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-start transition-all duration-200 ${
                      canEdit ? 'cursor-pointer hover:border-blue-300 hover:bg-blue-50/40' : ''
                    } ${on ? 'border-blue-200 bg-blue-50/50' : 'border-slate-200 bg-white'}`}
                  >
                    <span
                      className={`text-xs font-medium ${on ? 'text-slate-900' : 'text-slate-500'}`}
                    >
                      {label}
                    </span>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        on
                          ? 'border-blue-200 bg-blue-600 text-white'
                          : 'border-slate-200 bg-slate-100 text-slate-500'
                      }`}
                    >
                      {on ? ar.modules.on : ar.modules.off}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <p className="text-[11px] text-slate-400">
        {fillTemplate(ar.modules.summary, {
          count: modules.length,
          total: showsRealEstate ? MODULE_KEYS.length : SALES_MODULES.length,
        })}
      </p>

      {serverError ? <p className="text-xs font-medium text-rose-600">{serverError}</p> : null}

      {canEdit ? (
        <div className="flex justify-end border-t border-slate-100 pt-4">
          <Button onClick={() => void save()} disabled={!dirty || updateTenant.isPending}>
            {ar.modules.saveButton}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
