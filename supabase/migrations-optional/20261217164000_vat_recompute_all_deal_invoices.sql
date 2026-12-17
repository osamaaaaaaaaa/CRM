-- Recompute the VAT on the invoices the payment plan wrote at zero.
--
-- The payment plan form opened on "بدون ضريبة", so every invoice it generated from a deal
-- arrived at 0% VAT: on this tenant that is serials 27 to 31, five invoices, one of them
-- (0029) already marked paid. A tax invoice for 480,000 with no VAT on it is the kind of thing
-- an inspection finds, so those rows are recomputed at the tenant rate here, in one place, with
-- the same rounding rule the triggers use: vat = (base * rate + 5000) / 10000 on the discounted
-- base, total = base + vat.
--
-- It only touches invoices that came from a deal and carry a zero rate, which is the exact
-- shape the old default produced. An invoice someone deliberately zero-rated by hand has no
-- deal behind it and is left alone. Nothing is renumbered, nothing is deleted, and the payment
-- state is re-derived afterwards, so an invoice whose total grew past what was collected shows
-- the shortfall instead of claiming to be paid.

update public.invoices i
   set vat_rate_bp = t.vat_rate_bp,
       vat_minor    = ((i.subtotal_minor - i.discount_minor) * t.vat_rate_bp + 5000) / 10000,
       total_minor  = (i.subtotal_minor - i.discount_minor)
                      + ((i.subtotal_minor - i.discount_minor) * t.vat_rate_bp + 5000) / 10000
  from public.tenants t
 where t.id = i.tenant_id
   and i.vat_rate_bp = 0
   and i.deal_id is not null
   and i.status <> 'void'
   and i.subtotal_minor - i.discount_minor > 0;

do $$
declare
  r record;
begin
  for r in
    select p.invoice_id
      from public.invoice_payments p
     group by p.invoice_id
  loop
    perform private.recalc_invoice_payment_state(r.invoice_id);
  end loop;
end $$;
