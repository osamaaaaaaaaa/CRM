-- OPTIONAL, NOT PART OF THE APPLY SET.
--
-- Recomputes VAT at the tenant rate on the deal-generated invoices that are still drafts. A
-- draft has not gone to the customer, so correcting it changes no document anybody is holding.
-- Sent, partially paid and paid invoices are deliberately out of scope: adding VAT to an issued
-- invoice is a decision for the owner, not a bug fix, and it is the wider file beside this one.
--
-- The rounding is the same rule the triggers use: vat = (base * rate + 5000) / 10000 on the
-- discounted base, total = base + vat.

update public.invoices i
   set vat_rate_bp = t.vat_rate_bp,
       vat_minor    = ((i.subtotal_minor - i.discount_minor) * t.vat_rate_bp + 5000) / 10000,
       total_minor  = (i.subtotal_minor - i.discount_minor)
                      + ((i.subtotal_minor - i.discount_minor) * t.vat_rate_bp + 5000) / 10000
  from public.tenants t
 where t.id = i.tenant_id
   and i.vat_rate_bp = 0
   and i.deal_id is not null
   and i.status = 'draft'
   and i.subtotal_minor - i.discount_minor > 0;
