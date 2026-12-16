import type { Database } from '../../types/database';

/** One row of `platform_list_tenants()`: a tenant with its plan, state and usage. */
export type PlatformTenant =
  Database['public']['Functions']['platform_list_tenants']['Returns'][number];

/** The audit log's last write per tenant, from `platform_tenant_activity()`. */
export type TenantActivity =
  Database['public']['Functions']['platform_tenant_activity']['Returns'][number];

/** The payment facts recorded on a subscription, from `platform_tenant_billing()`. */
export type TenantBilling =
  Database['public']['Functions']['platform_tenant_billing']['Returns'][number];

/** What the extension panel sends: periods to add, plus how that payment arrived. */
export interface ExtendInput {
  tenantId: string;
  periods: number;
  paymentMethod: string | null;
  paymentReference: string;
  note: string;
}
