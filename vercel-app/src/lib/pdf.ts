import { q } from "@/lib/db";
import { ApiError } from "@/lib/accounting";
import { moneyAed, timeDubai, dubaiDay } from "@/lib/format";

/**
 * Minimal PDF writer (no third-party PDF library).
 * Uses only the built-in Helvetica fonts, so it works in the Next.js
 * server bundle without font files on disk.
 */
type Row = Record<string, unknown>;

function num(v: unknown): number {
  return Number(v ?? 0);
}
function s(v: unknown): string {
  return v === null || v === undefined || v === "" ? "—" : String(v);
}
function aed(fils: unknown): string {
  return moneyAed(num(fils));
}
function isUuid(v: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}

const PAGE_W = 595;
const PAGE_H = 842;
const LEFT = 40;
const WIDTH = 515;

const INK: [number, number, number] = [0.059, 0.133, 0.2];
const MUTED: [number, number, number] = [0.357, 0.439, 0.525];
const LINE: [number, number, number] = [0.843, 0.882, 0.918];
const HEAD_BG: [number, number, number] = [0.933, 0.953, 0.973];
const WHITE: [number, number, number] = [1, 1, 1];
const LIGHT: [number, number, number] = [0.737, 0.824, 0.91];

function clean(v: string): string {
  return v.replace(/[^\x20-\x7e]/g, "-");
}
function esc(v: string): string {
  return clean(v).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}
function rgb(c: [number, number, number]): string {
  return `${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)}`;
}
function textW(v: string, size: number, bold = false): number {
  // Rough Helvetica width estimate (average glyph ~0.52em, bold ~0.55em).
  return clean(v).length * size * (bold ? 0.56 : 0.52);
}

class Doc {
  pages: string[][] = [[]];
  y = 100; // top-down cursor
  private get ops() {
    return this.pages[this.pages.length - 1];
  }
  private py(yTop: number): number {
    return PAGE_H - yTop;
  }
  rect(x: number, yTop: number, w: number, h: number, fill: [number, number, number], stroke?: [number, number, number]) {
    const y = this.py(yTop + h);
    if (fill) this.ops.push(`${rgb(fill)} rg ${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f`);
    if (stroke) this.ops.push(`${rgb(stroke)} RG 0.5 w ${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re S`);
  }
  text(x: number, yTop: number, v: string, opts: { size?: number; bold?: boolean; color?: [number, number, number]; align?: "left" | "right"; width?: number } = {}) {
    const size = opts.size ?? 10;
    const bold = opts.bold ?? false;
    const color = opts.color ?? INK;
    let tx = x;
    if (opts.align === "right") tx = x + (opts.width ?? 0) - textW(v, size, bold);
    this.ops.push(`BT /${bold ? "F2" : "F1"} ${size} Tf ${rgb(color)} rg 1 0 0 1 ${tx.toFixed(1)} ${this.py(yTop + size).toFixed(1)} Tm (${esc(v)}) Tj ET`);
  }
  header(title: string, ref: string) {
    this.rect(0, 0, PAGE_W, 64, INK);
    this.text(40, 16, "POWERLINE MACHINERY", { size: 17, bold: true, color: WHITE });
    this.text(40, 38, "Heavy Equipment - United Arab Emirates", { size: 9.5, color: LIGHT });
    this.text(340, 16, title, { size: 13, bold: true, color: WHITE, align: "right", width: 215 });
    this.text(340, 34, ref, { size: 10, color: LIGHT, align: "right", width: 215 });
    this.y = 84;
  }
  footer() {
    for (const ops of this.pages) {
      ops.push(`BT /F1 8 Tf ${rgb(MUTED)} rg 1 0 0 1 40 26 Tm (${esc(`Generated ${timeDubai(new Date().toISOString())} (Asia/Dubai) - Powerline Machinery Business Operating Platform`)}) Tj ET`);
    }
  }
  kv(label: string, value: string, x = LEFT, w = 250) {
    this.text(x, this.y, label.toUpperCase(), { size: 8.5, bold: true, color: MUTED, width: w });
    this.text(x, this.y + 13, value, { size: 11, width: w });
    this.y += 32;
  }
  heading(v: string) {
    this.text(LEFT, this.y, v, { size: 11, bold: true });
    this.y += 20;
  }
  body(v: string, size = 9) {
    this.text(LEFT, this.y, v, { size, color: MUTED, width: WIDTH });
    this.y += 16;
  }
  table(columns: { title: string; width: number; align?: "left" | "right" }[], rows: string[][]) {
    const totalW = columns.reduce((sum, c) => sum + c.width, 0);
    const rowH = 20;
    // Header
    this.rect(LEFT, this.y, totalW, rowH, HEAD_BG);
    let x = LEFT;
    for (const c of columns) {
      this.text(x + 6, this.y + 6, c.title, { size: 8.5, bold: true, align: c.align ?? "left", width: c.width - 12 });
      x += c.width;
    }
    this.y += rowH;
    for (const row of rows) {
      if (this.y > PAGE_H - 90) {
        this.pages.push([]);
        this.y = 50;
      }
      this.rect(LEFT, this.y, totalW, rowH, WHITE, LINE);
      x = LEFT;
      row.forEach((cell, i) => {
        this.text(x + 6, this.y + 6, cell, { size: 9.5, align: columns[i].align ?? "left", width: columns[i].width - 12 });
        x += columns[i].width;
      });
      this.y += rowH;
    }
    this.y += 12;
  }
  totals(rows: [string, string][]) {
    const x = 330;
    for (const [label, value] of rows) {
      const bold = label === "Total";
      if (bold) this.rect(x, this.y, 225, 22, HEAD_BG);
      this.text(x + 8, this.y + 6, label, { size: bold ? 11 : 10, bold });
      this.text(x + 120, this.y + 6, value, { size: bold ? 11 : 10, bold, align: "right", width: 97 });
      this.y += 22;
    }
    this.y += 14;
  }
  build(): Buffer {
    const objects: string[] = [];
    // 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold, then per page: Page + Contents
    const pageObjs: number[] = [];
    const contentObjs: number[] = [];
    let next = 5;
    for (let i = 0; i < this.pages.length; i++) {
      pageObjs.push(next++);
      contentObjs.push(next++);
    }
    objects[0] = "<< /Type /Catalog /Pages 2 0 R >>";
    objects[1] = `<< /Type /Pages /Count ${this.pages.length} /Kids [${pageObjs.map((n) => `${n} 0 R`).join(" ")}] >>`;
    objects[2] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
    objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
    this.pages.forEach((ops, i) => {
      objects[pageObjs[i] - 1] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjs[i]} 0 R >>`;
      const stream = ops.join("\n");
      objects[contentObjs[i] - 1] = `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`;
    });
    let out = "%PDF-1.4\n";
    const offsets: number[] = [];
    objects.forEach((body, i) => {
      offsets.push(Buffer.byteLength(out, "latin1"));
      out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    });
    const xref = Buffer.byteLength(out, "latin1");
    out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const off of offsets) out += `${String(off).padStart(10, "0")} 00000 n \n`;
    out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return Buffer.from(out, "latin1");
  }
}

/* ------------------------------------------------------------------ */
/* Purchase Order PDF                                                   */
/* ------------------------------------------------------------------ */

export async function purchaseOrderPdf(owner: string, poId: string): Promise<{ buf: Buffer; filename: string }> {
  if (!isUuid(poId)) throw new ApiError(400, "Invalid purchase order id.");
  const [poR, linesR] = await Promise.all([
    q(owner, `select p.*, w.ref as job_ref, w.title as job_title from purchase_orders p
              left join work_orders w on w.id=p.job_id and w.owner_id=p.owner_id
              where p.owner_id=$1 and p.id=$2`, [owner, poId]),
    q(owner, "select * from purchase_order_lines where owner_id=$1 and po_id=$2 order by created_at", [owner, poId]),
  ]);
  const po = poR.rows[0] as Row | undefined;
  if (!po) throw new ApiError(404, "Purchase order not found.");
  let supplier: Row | undefined;
  if (po.supplier_id) {
    const sr = await q(owner, "select * from suppliers where owner_id=$1 and id=$2", [owner, po.supplier_id]);
    supplier = sr.rows[0] as Row | undefined;
  }
  const lines = linesR.rows as Row[];

  const doc = new Doc();
  doc.header("Purchase Order", s(po.ref));
  const leftY = doc.y;
  doc.kv("Supplier", s(po.supplier));
  doc.kv("Contact", [supplier?.contact_name, supplier?.phone].filter(Boolean).join(" - ") || "-");
  doc.kv("Email / TRN", [supplier?.email, supplier?.trn].filter(Boolean).join(" - ") || "-");
  const rightY = doc.y;
  doc.y = leftY;
  const rx = 305;
  doc.kv("PO Type", s(po.po_type), rx, 250);
  doc.kv("Status / Stage", `${s(po.status)} - Stage ${num(po.stage)} of 6`, rx, 250);
  doc.kv("Job", po.job_ref ? `${s(po.job_ref)} - ${s(po.job_title)}` : "-", rx, 250);
  doc.kv("Cost Centre", s(po.cost_centre), rx, 250);
  doc.kv("Created", po.created_at ? timeDubai(String(po.created_at)) : "-", rx, 250);
  doc.y = Math.max(rightY, doc.y) + 6;

  doc.heading("Order Lines");
  doc.table(
    [
      { title: "Type", width: 78 },
      { title: "Part / Service", width: 267 },
      { title: "Qty", width: 55, align: "right" },
      { title: "Unit Price", width: 75, align: "right" },
      { title: "Line Total", width: 75, align: "right" },
    ],
    lines.map((l) => [
      s(l.line_type),
      l.sku ? `${s(l.sku)} - ${s(l.description)}` : s(l.description),
      String(num(l.qty)),
      aed(l.unit_price_fils),
      aed(Math.round(num(l.qty) * num(l.unit_price_fils))),
    ])
  );
  doc.totals([
    ["Subtotal", aed(po.subtotal_fils)],
    [`VAT (${num(po.vat_rate)}%)`, aed(po.vat_fils)],
    ["Total", aed(po.total_fils)],
  ]);
  if (po.notes) {
    doc.text(LEFT, doc.y, "NOTES", { size: 9, bold: true, color: MUTED });
    doc.y += 13;
    doc.body(s(po.notes), 10);
    doc.y += 8;
  }
  doc.body("This order is valid only when Status is Approved. Goods are received into stock only after approval.");
  doc.footer();
  return { buf: doc.build(), filename: `${s(po.ref)}-purchase-order.pdf` };
}

/* ------------------------------------------------------------------ */
/* Supplier Invoice PDF                                                 */
/* ------------------------------------------------------------------ */

export async function supplierInvoicePdf(owner: string, invoiceId: string): Promise<{ buf: Buffer; filename: string }> {
  if (!isUuid(invoiceId)) throw new ApiError(400, "Invalid supplier invoice id.");
  const ivR = await q(owner, `select i.*, p.ref as po_ref, p.po_type, p.supplier, p.cost_centre,
      w.ref as job_ref, s.name as supplier_name, s.contact_name, s.phone, s.email, s.trn,
      coalesce(pay.paid,0)::bigint as paid_fils, coalesce(pay.count,0)::int as payment_count,
      coalesce(cred.credited,0)::bigint as credited_fils
      from supplier_invoices i
      join purchase_orders p on p.id=i.po_id and p.owner_id=i.owner_id
      left join work_orders w on w.id=p.job_id and w.owner_id=p.owner_id
      left join suppliers s on s.id=p.supplier_id and s.owner_id=i.owner_id
      left join (select invoice_id, sum(amount_fils) as paid, count(*) as count from supplier_invoice_payments where owner_id=$1 group by invoice_id) pay on pay.invoice_id=i.id
      left join (select invoice_id, sum(amount_fils) as credited from supplier_credit_notes where owner_id=$1 group by invoice_id) cred on cred.invoice_id=i.id
      where i.owner_id=$1 and i.id=$2`, [owner, invoiceId]);
  const iv = ivR.rows[0] as Row | undefined;
  if (!iv) throw new ApiError(404, "Supplier invoice not found.");
  const linesR = await q(owner, "select * from purchase_order_lines where owner_id=$1 and po_id=$2 order by created_at", [owner, iv.po_id]);
  const lines = linesR.rows as Row[];
  const paysR = await q(owner, "select * from supplier_invoice_payments where owner_id=$1 and invoice_id=$2 order by payment_date, created_at", [owner, iv.id]);
  const pays = paysR.rows as Row[];
  const totalFils = num(iv.total_fils);
  const paidFils = num(iv.paid_fils);
  const creditedFils = num(iv.credited_fils);
  const remainingFils = Math.max(totalFils - paidFils - creditedFils, 0);
  const paymentStatus = iv.status !== "Matched" ? "Not Payable" : paidFils <= 0 ? "Unpaid" : remainingFils <= 0 ? "Paid" : "Part Paid";

  const doc = new Doc();
  doc.header("Supplier Invoice", s(iv.supplier_invoice_no));
  const leftY = doc.y;
  doc.kv("Supplier", s(iv.supplier_name ?? iv.supplier));
  doc.kv("Contact", [iv.contact_name, iv.phone].filter(Boolean).join(" - ") || "-");
  doc.kv("Email / TRN", [iv.email, iv.trn].filter(Boolean).join(" - ") || "-");
  const rightY = doc.y;
  doc.y = leftY;
  const rx = 305;
  doc.kv("Purchase Order", `${s(iv.po_ref)} (${s(iv.po_type)})`, rx, 250);
  doc.kv("Status", s(iv.status), rx, 250);
  doc.kv("Payment", paymentStatus, rx, 250);
  doc.kv("Job", s(iv.job_ref), rx, 250);
  doc.kv("Recorded", iv.recorded_at ? timeDubai(String(iv.recorded_at)) : "-", rx, 250);
  doc.y = Math.max(rightY, doc.y) + 6;

  doc.heading("Invoice Amounts");
  doc.totals([
    ["Subtotal", aed(iv.subtotal_fils)],
    ["VAT", aed(iv.vat_fils)],
    ["Total", aed(iv.total_fils)],
    ["Paid", aed(paidFils)],
    ["Credit Notes", aed(creditedFils)],
    ["Still Payable", iv.status === "Matched" ? aed(remainingFils) : "-"],
  ]);
  if (pays.length > 0) {
    doc.heading("Payments");
    doc.table(
      [
        { title: "Date", width: 85 },
        { title: "Amount", width: 90, align: "right" },
        { title: "Method", width: 110 },
        { title: "Reference", width: 120 },
        { title: "Journal", width: 110 },
      ],
      pays.map((p) => [
        p.payment_date ? dubaiDay(p.payment_date) : "-",
        aed(p.amount_fils),
        s(p.method),
        s(p.reference),
        s(p.journal_ref),
      ])
    );
  }
  doc.heading("Purchase Order Lines (for reference)");
  doc.table(
    [
      { title: "Type", width: 78 },
      { title: "Part / Service", width: 267 },
      { title: "Qty", width: 55, align: "right" },
      { title: "Unit Price", width: 75, align: "right" },
      { title: "Line Total", width: 75, align: "right" },
    ],
    lines.map((l) => [
      s(l.line_type),
      l.sku ? `${s(l.sku)} - ${s(l.description)}` : s(l.description),
      l.line_type === "Material" ? `${num(l.received_qty)} / ${num(l.qty)}` : String(num(l.qty)),
      aed(l.unit_price_fils),
      aed(Math.round(num(l.qty) * num(l.unit_price_fils))),
    ])
  );
  doc.body(`3-Way Match Note: ${s(iv.match_note)}`);
  doc.footer();
  return { buf: doc.build(), filename: `${s(iv.supplier_invoice_no)}-supplier-invoice.pdf` };
}

/* ------------------------------------------------------------------ */
/* Supplier Statement PDF                                               */
/* ------------------------------------------------------------------ */

export async function supplierStatementPdf(owner: string, supplierId: string): Promise<{ buf: Buffer; filename: string }> {
  if (!isUuid(supplierId)) throw new ApiError(400, "Invalid supplier id.");
  const supR = await q(owner, "select * from suppliers where owner_id=$1 and id=$2", [owner, supplierId]);
  const sup = supR.rows[0] as Row | undefined;
  if (!sup) throw new ApiError(404, "Supplier not found.");
  const posR = await q(owner, "select * from purchase_orders where owner_id=$1 and supplier_id=$2 order by created_at", [owner, supplierId]);
  const pos = posR.rows as Row[];
  const invR = await q(owner, `select i.*, p.ref as po_ref from supplier_invoices i join purchase_orders p on p.id=i.po_id and p.owner_id=i.owner_id
    where i.owner_id=$1 and p.supplier_id=$2 order by i.recorded_at`, [owner, supplierId]);
  const invs = invR.rows as Row[];
  const payR = await q(owner, `select pay.* from supplier_invoice_payments pay join supplier_invoices i on i.id=pay.invoice_id and i.owner_id=pay.owner_id
    join purchase_orders p on p.id=i.po_id and p.owner_id=i.owner_id where pay.owner_id=$1 and p.supplier_id=$2 order by pay.payment_date, pay.created_at`, [owner, supplierId]);
  const pays = payR.rows as Row[];
  const credR = await q(owner, `select cn.* from supplier_credit_notes cn join supplier_invoices i on i.id=cn.invoice_id and i.owner_id=cn.owner_id
    join purchase_orders p on p.id=i.po_id and p.owner_id=i.owner_id where cn.owner_id=$1 and p.supplier_id=$2 order by cn.credit_date`, [owner, supplierId]);
  const creds = credR.rows as Row[];
  const matchedTotal = invs.filter((i) => i.status === "Matched").reduce((sum, i) => sum + num(i.total_fils), 0);
  const paidTotal = pays.reduce((sum, p) => sum + num(p.amount_fils), 0);
  const creditedTotal = creds.reduce((sum, c) => sum + num(c.amount_fils), 0);
  const balance = Math.max(matchedTotal - paidTotal - creditedTotal, 0);

  const doc = new Doc();
  doc.header("Supplier Statement", s(sup.name));
  const leftY = doc.y;
  doc.kv("Supplier", s(sup.name));
  doc.kv("Code", s(sup.code));
  doc.kv("Contact", [sup.contact_name, sup.phone].filter(Boolean).join(" - ") || "-");
  doc.kv("Email / TRN", [sup.email, sup.trn].filter(Boolean).join(" - ") || "-");
  const rightY = doc.y;
  doc.y = leftY;
  const rx = 305;
  doc.kv("Status", s(sup.status), rx, 250);
  doc.kv("Payment Terms", `${num(sup.payment_terms_days ?? 30)} days`, rx, 250);
  doc.kv("Purchase Orders", String(pos.length), rx, 250);
  doc.kv("Statement Date", timeDubai(new Date().toISOString()), rx, 250);
  doc.y = Math.max(rightY, doc.y) + 6;

  doc.heading("Purchase Orders");
  doc.table(
    [
      { title: "PO Ref", width: 95 },
      { title: "Type", width: 150 },
      { title: "Status", width: 85 },
      { title: "Total", width: 90, align: "right" },
      { title: "Expected", width: 95 },
    ],
    pos.map((p) => [s(p.ref), s(p.po_type), s(p.status), aed(p.total_fils), p.expected_delivery_date ? dubaiDay(p.expected_delivery_date) : "-"])
  );
  doc.heading("Supplier Invoices");
  doc.table(
    [
      { title: "Invoice", width: 95 },
      { title: "PO", width: 95 },
      { title: "Total", width: 85, align: "right" },
      { title: "Status", width: 85 },
      { title: "Due", width: 80 },
      { title: "Recorded", width: 75 },
    ],
    invs.map((i) => [s(i.supplier_invoice_no), s(i.po_ref), aed(i.total_fils), s(i.status), i.due_date ? dubaiDay(i.due_date) : "-", i.recorded_at ? timeDubai(String(i.recorded_at)).slice(0, 12) : "-"])
  );
  if (pays.length > 0) {
    doc.heading("Payments");
    doc.table(
      [
        { title: "Date", width: 85 },
        { title: "Amount", width: 90, align: "right" },
        { title: "Method", width: 110 },
        { title: "Reference", width: 120 },
        { title: "Reconciled", width: 110 },
      ],
      pays.map((p) => [p.payment_date ? dubaiDay(p.payment_date) : "-", aed(p.amount_fils), s(p.method), s(p.reference), p.reconciled ? "Yes" : "No"])
    );
  }
  if (creds.length > 0) {
    doc.heading("Credit Notes");
    doc.table(
      [
        { title: "Date", width: 85 },
        { title: "Amount", width: 90, align: "right" },
        { title: "Reason", width: 340 },
      ],
      creds.map((c) => [c.credit_date ? dubaiDay(c.credit_date) : "-", aed(c.amount_fils), s(c.reason)])
    );
  }
  doc.heading("Balance");
  doc.totals([
    ["Matched Invoices", aed(matchedTotal)],
    ["Paid", aed(paidTotal)],
    ["Credit Notes", aed(creditedTotal)],
    ["Total", aed(balance)],
  ]);
  doc.body("Balance is the amount still payable on matched invoices after payments and credit notes.");
  doc.footer();
  return { buf: doc.build(), filename: `${s(sup.code)}-supplier-statement.pdf` };
}

/* ------------------------------------------------------------------ */
/* Goods Receipt PDF                                                    */
/* ------------------------------------------------------------------ */

export async function goodsReceiptPdf(owner: string, receiptId: string): Promise<{ buf: Buffer; filename: string }> {
  if (!isUuid(receiptId)) throw new ApiError(400, "Invalid goods receipt id.");
  const grR = await q(owner, `select gr.*, p.ref as po_ref, p.supplier, p.po_type, p.status as po_status
    from goods_receipts gr join purchase_orders p on p.id=gr.po_id and p.owner_id=gr.owner_id
    where gr.owner_id=$1 and gr.id=$2`, [owner, receiptId]);
  const gr = grR.rows[0] as Row | undefined;
  if (!gr) throw new ApiError(404, "Goods receipt not found.");
  const linesR = await q(owner, "select * from purchase_order_lines where owner_id=$1 and po_id=$2 and line_type='Material' order by created_at", [owner, gr.po_id]);
  const lines = linesR.rows as Row[];
  const doc = new Doc();
  doc.header("Goods Receipt", s(gr.ref));
  const leftY = doc.y;
  doc.kv("Supplier", s(gr.supplier));
  doc.kv("Purchase Order", `${s(gr.po_ref)} (${s(gr.po_type)})`, LEFT, 250);
  doc.kv("Note", s(gr.note), LEFT, 250);
  const rightY = doc.y;
  doc.y = leftY;
  const rx = 305;
  doc.kv("PO Status", s(gr.po_status), rx, 250);
  doc.kv("Received At", gr.received_at ? timeDubai(String(gr.received_at)) : "-", rx, 250);
  doc.y = Math.max(rightY, doc.y) + 6;
  doc.heading("Received Lines (current received quantities on this PO)");
  doc.table(
    [
      { title: "Part", width: 95 },
      { title: "Description", width: 240 },
      { title: "Ordered", width: 70, align: "right" },
      { title: "Received", width: 110, align: "right" },
    ],
    lines.map((l) => [s(l.sku), s(l.description), String(num(l.qty)), `${num(l.received_qty)} / ${num(l.qty)}`])
  );
  doc.body("This receipt confirms goods received into stock. Quantities shown are the current received totals on the purchase order.");
  doc.footer();
  return { buf: doc.build(), filename: `${s(gr.ref)}-goods-receipt.pdf` };
}
