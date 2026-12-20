-- Local dev test data only (not a production migration).
-- Adds one 250-hr kit with 2 parts and links it to the DX140 machine via a service plan.
begin;

insert into products (owner_id, sku, name, unit, stock, reorder_at, cost_fils)
values ('11111111-1111-1111-1111-111111111111', 'HYD-001', 'Hydraulic oil filter', 'pc', 4, 2, 8500)
on conflict (owner_id, sku) do nothing;

insert into maintenance_kits (owner_id, name, interval_hours, version, notes)
select '11111111-1111-1111-1111-111111111111', 'DX140 250-hr service kit', 250, 1, 'Engine oil filter and hydraulic filter for 250-hr service.'
where not exists (
  select 1 from maintenance_kits where owner_id='11111111-1111-1111-1111-111111111111' and name='DX140 250-hr service kit'
);

insert into kit_items (owner_id, kit_id, product_id, sku, qty, alternative_sku)
select '11111111-1111-1111-1111-111111111111', k.id, p.id, v.sku, v.qty, v.alt
from maintenance_kits k
join (values ('FLT-001', 1, 'FLT-ALT-01'), ('HYD-001', 2, 'HYD-ALT-02')) as v(sku, qty, alt) on true
join products p on p.owner_id=k.owner_id and p.sku=v.sku
where k.owner_id='11111111-1111-1111-1111-111111111111' and k.name='DX140 250-hr service kit'
on conflict (owner_id, kit_id, sku) do nothing;

insert into service_plans (owner_id, machine_id, kit_id, meter_due)
select '11111111-1111-1111-1111-111111111111', m.id, k.id, 1500
from machines m, maintenance_kits k
where m.owner_id='11111111-1111-1111-1111-111111111111' and m.serial='SN-DX140-001'
  and k.owner_id='11111111-1111-1111-1111-111111111111' and k.name='DX140 250-hr service kit'
  and not exists (
    select 1 from service_plans sp
    where sp.owner_id=m.owner_id and sp.machine_id=m.id and sp.kit_id=k.id
  );

commit;
