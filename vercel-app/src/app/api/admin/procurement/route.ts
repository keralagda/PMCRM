import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { ApiError } from "@/lib/accounting";
import {
  getProcurementData, createSupplier, createProduct, adjustStock, reserveStock, releaseReservation,
  addTradingUnit, sellTradingUnit, createPurchaseRequest, decidePurchaseRequest, convertPurchaseRequest,
  createPurchaseOrder, submitPurchaseOrder, receiveGoods, acceptService, recordSupplierInvoice,
} from "@/lib/procurement";

export const dynamic = "force-dynamic";

function fail(e: unknown): Response {
  if (e instanceof ApiError) return Response.json({ error: e.message }, { status: e.status });
  console.error("procurement error", e);
  return Response.json({ error: "Server error." }, { status: 500 });
}

export async function GET() {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  try {
    return Response.json(await getProcurementData(ctx!.owner));
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return Response.json({ error: "Invalid body." }, { status: 400 });
  const actor = ctx!.authUserId;
  const owner = ctx!.owner;
  const withName = { ...body, requestedByName: ctx!.staffName ?? null };
  try {
    switch (String(body.op ?? "")) {
      case "create_supplier":
        return Response.json({ supplier: await createSupplier(owner, actor, body) }, { status: 201 });
      case "create_product":
        return Response.json({ product: await createProduct(owner, actor, body) }, { status: 201 });
      case "adjust_stock":
        return Response.json(await adjustStock(owner, actor, body));
      case "reserve_stock":
        return Response.json(await reserveStock(owner, actor, body), { status: 201 });
      case "release_reservation":
        return Response.json({ reservation: await releaseReservation(owner, actor, body) });
      case "add_trading_unit":
        return Response.json({ unit: await addTradingUnit(owner, actor, body) }, { status: 201 });
      case "sell_trading_unit":
        return Response.json({ unit: await sellTradingUnit(owner, actor, body) });
      case "create_pr":
        return Response.json({ request: await createPurchaseRequest(owner, actor, withName) }, { status: 201 });
      case "decide_pr":
        return Response.json({ request: await decidePurchaseRequest(owner, actor, body) });
      case "convert_pr":
        return Response.json({ po: await convertPurchaseRequest(owner, actor, body) }, { status: 201 });
      case "create_po":
        return Response.json({ po: await createPurchaseOrder(owner, actor, body) }, { status: 201 });
      case "submit_po":
        return Response.json({ po: await submitPurchaseOrder(owner, actor, withName) });
      case "receive_goods":
        return Response.json(await receiveGoods(owner, actor, body), { status: 201 });
      case "accept_service":
        return Response.json({ po: await acceptService(owner, actor, body) });
      case "record_invoice":
        return Response.json(await recordSupplierInvoice(owner, actor, body));
      default:
        return Response.json({ error: "Unknown op." }, { status: 400 });
    }
  } catch (e) {
    return fail(e);
  }
}
