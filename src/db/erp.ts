/**
 * Skema modul /keuangan (pembukuan berpasangan ala Zahir) dan /operasional (PO & pengiriman).
 *
 * Konvensi:
 * - ID teks (UUID) supaya satu dokumen beserta baris & jurnalnya bisa disimpan dalam satu batch D1 (atomik).
 * - Uang: bilangan bulat rupiah. Kuantitas: real (m², m³, pcs).
 * - Tanggal transaksi: teks "YYYY-MM-DD" (tanggal bisnis WIB), bukan timestamp.
 */
import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const created = {
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
};
const createdBy = () => integer("created_by");

/* ---------------------------------------------------------------- Akun (bagan akun) */

export const accountGroups = [
  "kas_bank",
  "piutang",
  "persediaan",
  "aset_lancar_lain",
  "aset_tetap",
  "akum_penyusutan",
  "hutang_usaha",
  "hutang_lain",
  "modal",
  "pendapatan",
  "hpp",
  "beban",
  "pendapatan_lain",
  "beban_lain",
] as const;
export type AccountGroup = (typeof accountGroups)[number];

export const accounts = sqliteTable(
  "fin_accounts",
  {
    id: id(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    group: text("grp").$type<AccountGroup>().notNull(),
    /** Penanda akun bawaan yang dipakai jurnal otomatis (mis. "piutang", "ppn_keluaran"). */
    systemKey: text("system_key"),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    note: text("note").notNull().default(""),
    ...created,
  },
  (t) => [uniqueIndex("fin_accounts_code_uq").on(t.code), uniqueIndex("fin_accounts_system_uq").on(t.systemKey)],
);

/* ---------------------------------------------------------------- Kontak & barang */

/** karyawan = Employee (EMPL-…), lainnya = Other/rekanan (OTHR-…) di "Data Nama" Zahir. */
export const contactKinds = ["pelanggan", "pemasok", "keduanya", "karyawan", "lainnya"] as const;
export type ContactKind = (typeof contactKinds)[number];

export const contacts = sqliteTable(
  "fin_contacts",
  {
    id: id(),
    kind: text("kind").$type<ContactKind>().notNull().default("pelanggan"),
    /** ID gaya Zahir: CUST-… (pelanggan), VNDR-… (pemasok), EMPL-… (karyawan/rekan). Kosong = belum punya ID. */
    code: text("code").notNull().default(""),
    name: text("name").notNull(),
    company: text("company").notNull().default(""),
    phone: text("phone").notNull().default(""),
    email: text("email").notNull().default(""),
    address: text("address").notNull().default(""),
    npwp: text("npwp").notNull().default(""),
    /** Termin bayar default (hari). */
    termDays: integer("term_days").notNull().default(0),
    note: text("note").notNull().default(""),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    ...created,
  },
  (t) => [index("fin_contacts_name_idx").on(t.name)],
);

export const itemKinds = ["barang_jadi", "bahan_baku", "jasa", "lainnya"] as const;
export type ItemKind = (typeof itemKinds)[number];

export const items = sqliteTable(
  "fin_items",
  {
    id: id(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    kind: text("kind").$type<ItemKind>().notNull().default("barang_jadi"),
    unit: text("unit").notNull().default("pcs"),
    sellPrice: integer("sell_price").notNull().default(0),
    /** Harga beli terakhir/standar, dipakai sebagai default di faktur pembelian. */
    buyPrice: integer("buy_price").notNull().default(0),
    trackStock: integer("track_stock", { mode: "boolean" }).notNull().default(true),
    minStock: real("min_stock").notNull().default(0),
    /** Opsional: produk di website yang terkait. */
    productId: integer("product_id"),
    /** Opsional: kelompok barang jadi (productLines) untuk pengelompokan Stok barang & pilihan form produksi. */
    productionLine: text("production_line").$type<ProductLine>(),
    /** Opsional: metode (khusus buis: tumbuk|cor|tulangan). */
    method: text("method").$type<ProductionMethod>(),
    /** Opsional: akun pendapatan khusus; kosong = otomatis dari jenis barang. */
    revenueAccountId: text("revenue_account_id"),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    note: text("note").notNull().default(""),
    ...created,
  },
  (t) => [uniqueIndex("fin_items_code_uq").on(t.code)],
);

/* ---------------------------------------------------------------- Jurnal */

export const journalSources = ["manual", "faktur", "penerimaan", "pembelian", "pembayaran", "kas", "pengiriman", "produksi", "penyesuaian", "zahir", "penyusutan", "retur", "giro"] as const;
export type JournalSource = (typeof journalSources)[number];

export const journals = sqliteTable(
  "fin_journals",
  {
    id: id(),
    number: text("number").notNull(),
    date: text("date").notNull(),
    memo: text("memo").notNull().default(""),
    source: text("source").$type<JournalSource>().notNull().default("manual"),
    sourceId: text("source_id"),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [index("fin_journals_date_idx").on(t.date), index("fin_journals_source_idx").on(t.source, t.sourceId)],
);

export const journalLines = sqliteTable(
  "fin_journal_lines",
  {
    id: id(),
    journalId: text("journal_id").notNull(),
    date: text("date").notNull(),
    accountId: text("account_id").notNull(),
    debit: integer("debit").notNull().default(0),
    credit: integer("credit").notNull().default(0),
    memo: text("memo").notNull().default(""),
    contactId: text("contact_id"),
    sort: integer("sort").notNull().default(0),
    projectId: text("project_id"),
    departmentId: text("department_id"),
  },
  (t) => [index("fin_jl_journal_idx").on(t.journalId), index("fin_jl_account_idx").on(t.accountId, t.date)],
);

/* ---------------------------------------------------------------- Operasional: armada, sopir, pesanan, pengiriman */

export const vehicles = sqliteTable(
  "ops_vehicles",
  {
    id: id(),
    plate: text("plate").notNull(),
    name: text("name").notNull().default(""),
    capacity: text("capacity").notNull().default(""),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    note: text("note").notNull().default(""),
    /** ID perangkat GPS di truk (IMEI atau ID yang dikirim perangkat/gateway). */
    gpsDeviceId: text("gps_device_id"),
    /** Masa berlaku STNK & KIR (YYYY-MM-DD); peringatan di Ringkasan bila sisa <= 30 hari. */
    stnkExpiry: text("stnk_expiry"),
    kirExpiry: text("kir_expiry"),
    /** Tag rekap armada (padanan `vehicles.tag` app lama), mis. "Truk 1". */
    tag: text("tag"),
    ...created,
  },
  (t) => [uniqueIndex("ops_vehicles_gps_device").on(t.gpsDeviceId)],
);

export const positionSources = ["gps", "hp"] as const;
export type PositionSource = (typeof positionSources)[number];

/** Riwayat posisi truk: dari perangkat GPS atau HP sopir selama mengantar. */
export const positions = sqliteTable(
  "ops_positions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    vehicleId: text("vehicle_id").notNull(),
    lat: real("lat").notNull(),
    lng: real("lng").notNull(),
    /** km/jam */
    speed: real("speed"),
    heading: real("heading"),
    accuracy: real("accuracy"),
    /** Waktu posisi direkam (unix detik). */
    at: integer("at").notNull(),
    receivedAt: integer("received_at").notNull(),
    source: text("source", { enum: positionSources }).notNull().default("gps"),
    /** Pengguna (sopir) yang mengirim dari HP. */
    userId: integer("user_id"),
  },
  (t) => [index("ops_positions_vehicle_at").on(t.vehicleId, t.at)],
);

export const drivers = sqliteTable("ops_drivers", {
  id: id(),
  name: text("name").notNull(),
  phone: text("phone").notNull().default(""),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  note: text("note").notNull().default(""),
  /** Nomor SIM & masa berlakunya (YYYY-MM-DD); peringatan di Ringkasan bila sisa <= 30 hari. */
  licenseNo: text("license_no"),
  licenseExpiry: text("license_expiry"),
  ...created,
});

/** Status pembayaran PO yang dibaca dari faktur/surat jalan Zahir (nominal sengaja tidak disimpan agar sopir tak melihat harga). */
export const paymentStatuses = ["lunas", "belum_lunas", "tempo", "tidak_diketahui"] as const;
export type PaymentStatus = (typeof paymentStatuses)[number];

export const orderStatuses = ["draft", "dikonfirmasi", "dikirim_sebagian", "terkirim", "selesai", "batal"] as const;
export type OrderStatus = (typeof orderStatuses)[number];

export const orders = sqliteTable(
  "ops_orders",
  {
    id: id(),
    number: text("number").notNull(),
    date: text("date").notNull(),
    contactId: text("contact_id").notNull(),
    /** Nomor PO dari pelanggan (bila ada). */
    customerRef: text("customer_ref").notNull().default(""),
    project: text("project").notNull().default(""),
    address: text("address").notNull().default(""),
    mapsUrl: text("maps_url").notNull().default(""),
    siteContact: text("site_contact").notNull().default(""),
    requestedDate: text("requested_date"),
    status: text("status").$type<OrderStatus>().notNull().default("dikonfirmasi"),
    ongkir: integer("ongkir").notNull().default(0),
    discount: integer("discount").notNull().default(0),
    taxable: integer("taxable", { mode: "boolean" }).notNull().default(false),
    /** PO internal (antar unit sendiri, padanan `orders.isInternal`): tidak menagih pelanggan. */
    isInternal: integer("is_internal", { mode: "boolean" }).notNull().default(false),
    note: text("note").notNull().default(""),
    /** Nomor faktur/surat jalan Zahir asal impor (anti-dobel). */
    externalRef: text("external_ref"),
    paymentStatus: text("payment_status").$type<PaymentStatus>(),
    /** Pengguna (users.id) yang mengonfirmasi status bayar belum_lunas/tidak_diketahui. */
    paymentConfirmedBy: integer("payment_confirmed_by"),
    paymentConfirmedAt: integer("payment_confirmed_at", { mode: "timestamp" }),
    /** Alasan pembatalan (3-500 huruf), pengguna pembatal (users.id), dan waktunya. */
    cancelReason: text("cancel_reason"),
    cancelledBy: integer("cancelled_by"),
    cancelledAt: integer("cancelled_at", { mode: "timestamp" }),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [uniqueIndex("ops_orders_number_uq").on(t.number), index("ops_orders_status_idx").on(t.status, t.date), index("ops_orders_external_idx").on(t.externalRef)],
);

export const orderLines = sqliteTable(
  "ops_order_lines",
  {
    id: id(),
    orderId: text("order_id").notNull(),
    itemId: text("item_id").notNull(),
    description: text("description").notNull().default(""),
    qty: real("qty").notNull(),
    unit: text("unit").notNull().default(""),
    price: integer("price").notNull().default(0),
    /** Jumlah yang benar-benar dimuat saat muat bertahap (padanan `orderItems.loadedQuantity`); kosong = sebesar qty. */
    loadedQty: real("loaded_qty"),
    /** Kunci stok gudang saat barang disiapkan (padanan `orderItems.stockKey`). */
    stockKey: text("stock_key"),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [index("ops_ol_order_idx").on(t.orderId)],
);

/**
 * Urutan alur: dijadwalkan -> dimuat -> berangkat -> tiba -> terkirim (tertunda & batal di luar urutan).
 * Padanan inventori-ops: unassigned/assigned=dijadwalkan, ready=dimuat, in_transit=berangkat, arrived=tiba,
 * delayed=tertunda, delivered=terkirim, cancelled=batal.
 */
export const deliveryStatuses = ["dijadwalkan", "dimuat", "berangkat", "tiba", "tertunda", "terkirim", "batal"] as const;
export type DeliveryStatus = (typeof deliveryStatuses)[number];

export const deliveries = sqliteTable(
  "ops_deliveries",
  {
    id: id(),
    number: text("number").notNull(),
    orderId: text("order_id").notNull(),
    date: text("date").notNull(),
    vehicleId: text("vehicle_id"),
    driverId: text("driver_id"),
    status: text("status").$type<DeliveryStatus>().notNull().default("dijadwalkan"),
    /** DO toko / material (tempo) yang diambil lewat surat jalan ini — log ambil barang (10/12/2026). */
    doId: text("do_id"),
    /** Waktu "Sudah dimuat", berangkat, tiba di tujuan, terkirim; alasan bila tertunda. */
    loadedAt: integer("loaded_at", { mode: "timestamp" }),
    departedAt: integer("departed_at", { mode: "timestamp" }),
    arrivedAt: integer("arrived_at", { mode: "timestamp" }),
    deliveredAt: integer("delivered_at", { mode: "timestamp" }),
    delayReason: text("delay_reason"),
    /** Koreksi jam tiba (Sasaran Mutu pengiriman tepat waktu): jam tiba sebenarnya; arrived_at asli tetap tersimpan. Alasan min. 10 huruf. */
    arrivalCorrectedAt: integer("arrival_corrected_at", { mode: "timestamp" }),
    arrivalCorrectedBy: integer("arrival_corrected_by"),
    arrivalCorrectionMadeAt: integer("arrival_correction_made_at", { mode: "timestamp" }),
    arrivalCorrectionReason: text("arrival_correction_reason"),
    /** Nama pengguna yang mengoreksi jam tiba (padanan `deliveries.arrivalCorrectedByName`). */
    arrivalCorrectedByName: text("arrival_corrected_by_name"),
    /** Nama pengguna yang menandai "Sudah dimuat" (padanan `deliveries.loadedByName`). */
    loadedByName: text("loaded_by_name"),
    /** Catatan muat dari gudang, mis. selisih jumlah (padanan `deliveries.loadNote`). */
    loadNote: text("load_note"),
    receivedBy: text("received_by").notNull().default(""),
    proofKey: text("proof_key"),
    note: text("note").notNull().default(""),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [uniqueIndex("ops_deliveries_number_uq").on(t.number), index("ops_deliveries_date_idx").on(t.date, t.status), index("ops_deliveries_order_idx").on(t.orderId)],
);

export const deliveryLines = sqliteTable(
  "ops_delivery_lines",
  {
    id: id(),
    deliveryId: text("delivery_id").notNull(),
    orderLineId: text("order_line_id").notNull(),
    itemId: text("item_id").notNull(),
    qty: real("qty").notNull(),
  },
  (t) => [index("ops_dl_delivery_idx").on(t.deliveryId), index("ops_dl_orderline_idx").on(t.orderLineId)],
);

/* ---------------------------------------------------------------- Persediaan */

export const stockSources = ["pengiriman", "produksi", "pembelian", "penyesuaian", "saldo_awal", "konversi"] as const;
export type StockSource = (typeof stockSources)[number];

export const stockMoves = sqliteTable(
  "inv_stock_moves",
  {
    id: id(),
    itemId: text("item_id").notNull(),
    date: text("date").notNull(),
    /** Positif = masuk, negatif = keluar. */
    qty: real("qty").notNull(),
    /** Nilai rupiah pergerakan (bertanda sama dengan qty), dasar harga pokok rata-rata. */
    value: integer("value").notNull().default(0),
    source: text("source").$type<StockSource>().notNull(),
    sourceId: text("source_id"),
    note: text("note").notNull().default(""),
    ...created,
  },
  (t) => [index("inv_sm_item_idx").on(t.itemId, t.date), index("inv_sm_source_idx").on(t.source, t.sourceId)],
);

/** Kategori hasil produksi lapangan: mandor mengisi precast, QC mengisi paving, kantor keduanya. */
export const productionCategories = ["precast", "paving"] as const;
export type ProductionCategory = (typeof productionCategories)[number];

export const productions = sqliteTable(
  "inv_productions",
  {
    id: id(),
    number: text("number").notNull(),
    date: text("date").notNull(),
    /** Upah/overhead produksi yang dibebankan ke nilai barang jadi. */
    laborCost: integer("labor_cost").notNull().default(0),
    note: text("note").notNull().default(""),
    /** Kolom lapangan (F-IB-02), kosong untuk dokumen lama. */
    category: text("category").$type<ProductionCategory>(),
    /** Kode batch otomatis "<prefix>-<yymmdd WIB>-<nn>", mis. PB-261005-01. */
    batchCode: text("batch_code"),
    leader: text("leader"),
    target: real("target"),
    cementBags: real("cement_bags"),
    /** Khusus paving: jumlah papan & produk gagal (reject). */
    boards: real("boards"),
    rejects: real("rejects"),
    /** Kendala produksi dari PIC, mis. "Mesin trouble"; rincian di note. */
    issues: text("issues", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    /** Kunci R2 foto produksi (folder produksi/). */
    photoKey: text("photo_key"),
    /** Mutu (setara app live): quantity hasil = Grade A (menambah stok); Grade B = reject masih dijual; rejects = tidak dijual. Keduanya hanya dicatat. */
    gradeB: real("grade_b"),
    /** Khusus buis: tumbuk|cor|tulangan. */
    method: text("method").$type<ProductionMethod>(),
    /** Bagian adukan, mis. "kepalaan" (padanan `productionOutputs.mixPart`). */
    mixPart: text("mix_part"),
    /** Semen curah (kg), khusus paving. */
    cementKg: real("cement_kg"),
    /** Adukan cor bersama (inv_production_batches.id); cement_bags dokumen ini dikosongkan agar rasio tak ganda. */
    batchId: text("batch_id"),
    /** Catatan mix desain (qc_mix_logs.id) asal baris paving otomatis. */
    mixLogId: text("mix_log_id"),
    /** TTD ketidaksesuaian (Grade B/reject): Manager in charge lalu Pimpinan; gambar TTD dari users.signature_key. */
    rejectManagerBy: integer("reject_manager_by"),
    rejectManagerAt: integer("reject_manager_at", { mode: "timestamp" }),
    rejectLeaderBy: integer("reject_leader_by"),
    rejectLeaderAt: integer("reject_leader_at", { mode: "timestamp" }),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [index("inv_productions_batch_idx").on(t.batchCode), index("inv_productions_adukan_idx").on(t.batchId)],
);

export const productionLines = sqliteTable(
  "inv_production_lines",
  {
    id: id(),
    productionId: text("production_id").notNull(),
    /** "hasil" = barang jadi yang dihasilkan, "bahan" = bahan baku terpakai. */
    role: text("role").$type<"hasil" | "bahan">().notNull(),
    itemId: text("item_id").notNull(),
    qty: real("qty").notNull(),
  },
  (t) => [index("inv_pl_prod_idx").on(t.productionId)],
);

export const adjustments = sqliteTable(
  "inv_adjustments",
  {
    id: id(),
    number: text("number").notNull(),
    date: text("date").notNull(),
    itemId: text("item_id").notNull(),
    qty: real("qty").notNull(),
    /** Nilai per satuan untuk penambahan; pengurangan memakai harga pokok rata-rata. */
    unitCost: integer("unit_cost").notNull().default(0),
    reason: text("reason").notNull().default(""),
    /** Terisi bila penyesuaian ini selisih sebuah stok opname (inv_counts.id); dikelola dari dokumen opname. */
    countId: text("count_id"),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [index("inv_adj_count_idx").on(t.countId)],
);

/* ---------------------------------------------------------------- Penjualan */

export const invoices = sqliteTable(
  "fin_invoices",
  {
    id: id(),
    number: text("number").notNull(),
    date: text("date").notNull(),
    dueDate: text("due_date").notNull(),
    contactId: text("contact_id").notNull(),
    orderId: text("order_id"),
    subtotal: integer("subtotal").notNull().default(0),
    discount: integer("discount").notNull().default(0),
    ongkir: integer("ongkir").notNull().default(0),
    taxable: integer("taxable", { mode: "boolean" }).notNull().default(false),
    taxRate: real("tax_rate").notNull().default(0),
    tax: integer("tax").notNull().default(0),
    total: integer("total").notNull().default(0),
    /** Disimpan ulang setiap ada penerimaan, untuk daftar & status cepat. */
    paid: integer("paid").notNull().default(0),
    note: text("note").notNull().default(""),
    void: integer("void", { mode: "boolean" }).notNull().default(false),
    /** Faktur saldo awal hasil impor Zahir (tanpa jurnal; saldo sudah di buku besar) dan nomor asli Zahir. */
    openingBatchId: text("opening_batch_id"),
    extRef: text("ext_ref"),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [uniqueIndex("fin_invoices_number_uq").on(t.number), index("fin_invoices_contact_idx").on(t.contactId, t.date), index("fin_invoices_order_idx").on(t.orderId)],
);

export const invoiceLines = sqliteTable(
  "fin_invoice_lines",
  {
    id: id(),
    invoiceId: text("invoice_id").notNull(),
    itemId: text("item_id"),
    orderLineId: text("order_line_id"),
    accountId: text("account_id").notNull(),
    description: text("description").notNull().default(""),
    qty: real("qty").notNull(),
    unit: text("unit").notNull().default(""),
    price: integer("price").notNull().default(0),
    amount: integer("amount").notNull().default(0),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [index("fin_il_invoice_idx").on(t.invoiceId), index("fin_il_orderline_idx").on(t.orderLineId)],
);

export const receipts = sqliteTable(
  "fin_receipts",
  {
    id: id(),
    number: text("number").notNull(),
    date: text("date").notNull(),
    contactId: text("contact_id").notNull(),
    /** Akun kas/bank penerima, atau akun uang muka pelanggan saat memakai deposit. */
    accountId: text("account_id").notNull(),
    amount: integer("amount").notNull(),
    memo: text("memo").notNull().default(""),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [uniqueIndex("fin_receipts_number_uq").on(t.number), index("fin_receipts_contact_idx").on(t.contactId)],
);

export const receiptAllocations = sqliteTable(
  "fin_receipt_allocations",
  {
    id: id(),
    receiptId: text("receipt_id").notNull(),
    invoiceId: text("invoice_id").notNull(),
    amount: integer("amount").notNull(),
  },
  (t) => [index("fin_ra_receipt_idx").on(t.receiptId), index("fin_ra_invoice_idx").on(t.invoiceId)],
);

/* ---------------------------------------------------------------- Pembelian */

export const bills = sqliteTable(
  "fin_bills",
  {
    id: id(),
    number: text("number").notNull(),
    supplierRef: text("supplier_ref").notNull().default(""),
    date: text("date").notNull(),
    dueDate: text("due_date").notNull(),
    contactId: text("contact_id").notNull(),
    subtotal: integer("subtotal").notNull().default(0),
    discount: integer("discount").notNull().default(0),
    taxable: integer("taxable", { mode: "boolean" }).notNull().default(false),
    taxRate: real("tax_rate").notNull().default(0),
    tax: integer("tax").notNull().default(0),
    total: integer("total").notNull().default(0),
    paid: integer("paid").notNull().default(0),
    note: text("note").notNull().default(""),
    void: integer("void", { mode: "boolean" }).notNull().default(false),
    /** Faktur saldo awal hasil impor Zahir (tanpa jurnal; saldo sudah di buku besar) dan nomor asli Zahir. */
    openingBatchId: text("opening_batch_id"),
    extRef: text("ext_ref"),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [uniqueIndex("fin_bills_number_uq").on(t.number), index("fin_bills_contact_idx").on(t.contactId, t.date)],
);

export const billLines = sqliteTable(
  "fin_bill_lines",
  {
    id: id(),
    billId: text("bill_id").notNull(),
    itemId: text("item_id"),
    accountId: text("account_id").notNull(),
    description: text("description").notNull().default(""),
    qty: real("qty").notNull(),
    unit: text("unit").notNull().default(""),
    price: integer("price").notNull().default(0),
    amount: integer("amount").notNull().default(0),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [index("fin_bl_bill_idx").on(t.billId)],
);

export const payments = sqliteTable(
  "fin_payments",
  {
    id: id(),
    number: text("number").notNull(),
    date: text("date").notNull(),
    contactId: text("contact_id").notNull(),
    accountId: text("account_id").notNull(),
    amount: integer("amount").notNull(),
    memo: text("memo").notNull().default(""),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [uniqueIndex("fin_payments_number_uq").on(t.number), index("fin_payments_contact_idx").on(t.contactId)],
);

export const paymentAllocations = sqliteTable(
  "fin_payment_allocations",
  {
    id: id(),
    paymentId: text("payment_id").notNull(),
    billId: text("bill_id").notNull(),
    amount: integer("amount").notNull(),
  },
  (t) => [index("fin_pa_payment_idx").on(t.paymentId), index("fin_pa_bill_idx").on(t.billId)],
);

/* ---------------------------------------------------------------- Kas & bank */

export const cashKinds = ["masuk", "keluar", "transfer"] as const;
export type CashKind = (typeof cashKinds)[number];

export const cashTxns = sqliteTable(
  "fin_cash_txns",
  {
    id: id(),
    number: text("number").notNull(),
    date: text("date").notNull(),
    kind: text("kind").$type<CashKind>().notNull(),
    /** Akun kas/bank yang menerima (masuk) atau mengeluarkan (keluar / sumber transfer). */
    accountId: text("account_id").notNull(),
    /** Hanya untuk transfer: akun kas/bank tujuan. */
    toAccountId: text("to_account_id"),
    contactId: text("contact_id"),
    amount: integer("amount").notNull().default(0),
    memo: text("memo").notNull().default(""),
    /** Proyek di kepala transaksi (Zahir: "Proyek"). */
    projectId: text("project_id"),
    /** "rekam" = sudah dijurnal; "draft" = Rekam Draft (belum masuk jurnal). */
    status: text("status").$type<"rekam" | "draft">().notNull().default("rekam"),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [uniqueIndex("fin_cash_number_uq").on(t.number), index("fin_cash_date_idx").on(t.date)],
);

export const cashLines = sqliteTable(
  "fin_cash_lines",
  {
    id: id(),
    cashId: text("cash_id").notNull(),
    accountId: text("account_id").notNull(),
    amount: integer("amount").notNull(),
    memo: text("memo").notNull().default(""),
    /** Job (proyek) per baris alokasi dana; kosong = ikut proyek kepala. */
    projectId: text("project_id"),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [index("fin_cl_cash_idx").on(t.cashId)],
);

/* ---------------------------------------------------------------- Penomoran */

export const sequences = sqliteTable("sys_sequences", {
  key: text("key").primaryKey(),
  value: integer("value").notNull().default(0),
});

/* ================================================================================================
 * Port inventori-ops (migrasi 0005): jejak PO, pelacakan publik, notifikasi, piket, QC, barang masuk,
 * uji pasir, kalender, rekap ISO, keamanan data. Aturan: lihat keputusan K1-K9 port operasional.
 * Kunci berkas (*_key) = kunci objek R2 (binding MEDIA), disajikan privat lewat /operasional/berkas/.
 * ============================================================================================== */

export type MaterialLine = { name: string; qty: number | null; unit: string };

/* ---------------------------------------------------------------- PO & pengiriman: jejak */

/** Jejak PO yang dihapus (snapshot ringkas untuk audit). */
export const orderDeletions = sqliteTable(
  "ops_order_deletions",
  {
    id: id(),
    orderId: text("order_id").notNull(),
    number: text("number").notNull(),
    customerName: text("customer_name").notNull().default(""),
    customerPhone: text("customer_phone").notNull().default(""),
    reason: text("reason").notNull(),
    snapshot: text("snapshot", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    deletedBy: integer("deleted_by"),
    deletedAt: integer("deleted_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  },
  (t) => [index("ops_order_deletions_at_idx").on(t.deletedAt), index("ops_order_deletions_number_idx").on(t.number)],
);

/** Riwayat perubahan status surat jalan. */
export const deliveryHistory = sqliteTable(
  "ops_delivery_history",
  {
    id: id(),
    deliveryId: text("delivery_id").notNull(),
    fromStatus: text("from_status").$type<DeliveryStatus>(),
    toStatus: text("to_status").$type<DeliveryStatus>().notNull(),
    /** users.id yang mengubah, atau ops_drivers.id bila sopir sendiri. */
    changedBy: integer("changed_by"),
    changedByDriver: text("changed_by_driver"),
    note: text("note").notNull().default(""),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  },
  (t) => [index("ops_dh_delivery_idx").on(t.deliveryId, t.createdAt)],
);

export const proofKinds = ["photo", "signature", "document"] as const;
export type ProofKind = (typeof proofKinds)[number];
/** Maksimal foto bukti per surat jalan. */
export const MAX_DELIVERY_PROOFS = 4;

/** Foto bukti pengiriman (maks 4 per surat jalan); kolom lama ops_deliveries.proof_key tetap dibaca. */
export const deliveryProofs = sqliteTable(
  "ops_delivery_proofs",
  {
    id: id(),
    deliveryId: text("delivery_id").notNull(),
    kind: text("kind").$type<ProofKind>().notNull().default("photo"),
    fileKey: text("file_key").notNull(),
    originalName: text("original_name").notNull().default(""),
    createdBy: createdBy(),
    createdByDriver: text("created_by_driver"),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  },
  (t) => [index("ops_dp_delivery_idx").on(t.deliveryId)],
);

/** Tautan lacak publik untuk tamu (/kiriman/[token]); yang disimpan hanya SHA-256 token. */
export const trackingLinks = sqliteTable(
  "ops_tracking_links",
  {
    id: id(),
    deliveryId: text("delivery_id").notNull(),
    tokenHash: text("token_hash").notNull(),
    lastAccessedAt: integer("last_accessed_at", { mode: "timestamp" }),
    createdBy: createdBy(),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  },
  (t) => [uniqueIndex("ops_tl_token_uq").on(t.tokenHash), index("ops_tl_delivery_idx").on(t.deliveryId)],
);

/* ---------------------------------------------------------------- Notifikasi & push */

/** po_baru = PO baru perlu diperiksa/menunggu dimuat; dimuat = sudah dimuat; status_kirim = perubahan status SJ (refId = id SJ). */
export const notificationKinds = ["po_baru", "dimuat", "status_kirim", "umum"] as const;
export type NotificationKind = (typeof notificationKinds)[number];

/** Notifikasi dalam aplikasi untuk kantor/gudang (refId = id PO atau SJ sesuai kind). */
export const notifications = sqliteTable(
  "ops_notifications",
  {
    id: id(),
    kind: text("kind").$type<NotificationKind>().notNull(),
    refId: text("ref_id").notNull().default(""),
    title: text("title").notNull(),
    message: text("message").notNull().default(""),
    readAt: integer("read_at", { mode: "timestamp" }),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  },
  (t) => [index("ops_notif_read_idx").on(t.readAt, t.createdAt), index("ops_notif_ref_idx").on(t.kind, t.refId)],
);

/** Langganan Web Push per perangkat. */
export const pushSubscriptions = sqliteTable(
  "ops_push_subscriptions",
  {
    id: id(),
    userId: integer("user_id").notNull(),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent").notNull().default(""),
    /** Hasil kirim terakhir dari layanan push (padanan `pushSubscriptions.lastResult`), dipakai cron membuang langganan mati. */
    lastResult: text("last_result"),
    lastSentAt: integer("last_sent_at", { mode: "timestamp" }),
    lastTitle: text("last_title"),
    ...created,
  },
  (t) => [uniqueIndex("ops_push_endpoint_uq").on(t.endpoint), index("ops_push_user_idx").on(t.userId)],
);

/* ---------------------------------------------------------------- Piket & keamanan data */

/** Piket per akun (pengganti Duty Phone): endedAt kosong = sedang piket. Shift basi > 24 jam ditutup otomatis. */
export const dutyShifts = sqliteTable(
  "ops_duty_shifts",
  {
    id: id(),
    userId: integer("user_id").notNull(),
    userName: text("user_name").notNull(),
    startedAt: integer("started_at", { mode: "timestamp" }).notNull(),
    endedAt: integer("ended_at", { mode: "timestamp" }),
    handoverNote: text("handover_note").notNull().default(""),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  },
  (t) => [index("ops_ds_user_idx").on(t.userId, t.endedAt), index("ops_ds_started_idx").on(t.startedAt)],
);

/** Log aktivitas: siapa, kapan, apa (tanpa password/PIN/foto). Id integer karena volumenya tinggi. */
export const activityLogs = sqliteTable(
  "ops_activity_logs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    at: integer("at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
    userId: integer("user_id"),
    userName: text("user_name"),
    role: text("role"),
    /** Pola "modul.aksi", mis. "produksi.simpan". */
    action: text("action").notNull(),
    label: text("label").notNull(),
    summary: text("summary"),
    /** Isi permintaan yang sudah disamarkan, dipotong 2000 huruf. */
    details: text("details"),
    success: integer("success", { mode: "boolean" }).notNull().default(true),
    ip: text("ip"),
    device: text("device"),
  },
  (t) => [index("ops_al_at_idx").on(t.at), index("ops_al_user_idx").on(t.userId, t.at)],
);

/** Riwayat backup. */
export const backupRuns = sqliteTable(
  "ops_backup_runs",
  {
    id: id(),
    at: integer("at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
    userId: integer("user_id"),
    userName: text("user_name"),
    folder: text("folder"),
    tables: integer("tables_count").notNull().default(0),
    rows: integer("rows_count").notNull().default(0),
    photos: integer("photos_count").notNull().default(0),
    newPhotos: integer("new_photos_count").notNull().default(0),
  },
  (t) => [index("ops_br_at_idx").on(t.at)],
);

/* ---------------------------------------------------------------- QC: mix desain & uji kuat tekan */

export const qcScopes = ["paving", "beton"] as const;
export type QcScope = (typeof qcScopes)[number];

export const mixLayers = ["badan", "kepalaan", "lainnya"] as const;
export type MixLayer = (typeof mixLayers)[number];
/** gagal = sempat dipakai tapi hasilnya gagal; masuk rekapan bersama yang ditolak. */
export const mixDesignStatuses = ["diajukan", "disetujui", "ditolak", "gagal"] as const;
export type MixDesignStatus = (typeof mixDesignStatuses)[number];
export const checkStatuses = ["sesuai", "tidak_sesuai", "perlu_perbaikan"] as const;
export type CheckStatus = (typeof checkStatuses)[number];
/** Alur ACC: menunggu -> disetujui (TTD), atau revisi (dikembalikan ke QC dengan catatan). */
export const reviewStatuses = ["menunggu", "disetujui", "revisi"] as const;
export type ReviewStatus = (typeof reviewStatuses)[number];

/** Template komposisi mix desain yang diajukan QC dan disetujui kantor. */
export const mixDesigns = sqliteTable(
  "qc_mix_designs",
  {
    id: id(),
    name: text("name").notNull(),
    layer: text("layer").$type<MixLayer>().notNull(),
    product: text("product").notNull(),
    materials: text("materials", { mode: "json" }).$type<MaterialLine[]>().notNull(),
    notes: text("notes").notNull().default(""),
    status: text("status").$type<MixDesignStatus>().notNull().default("diajukan"),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    createdBy: createdBy(),
    approvedBy: integer("approved_by"),
    approvedAt: integer("approved_at", { mode: "timestamp" }),
    reviewNote: text("review_note"),
    /** Dipindah ke rekapan (tidak dipakai lagi/gagal): alasan, oleh siapa, kapan. */
    retiredReason: text("retired_reason"),
    retiredBy: integer("retired_by"),
    retiredAt: integer("retired_at", { mode: "timestamp" }),
    /** Bagian pemilik template: paving (Team Leader Paving) atau beton (QC Beton: U-Ditch, Buis vibrasi, Kanstin). */
    scope: text("scope").$type<QcScope>().notNull().default("paving"),
    ...created,
  },
  (t) => [index("qc_md_status_idx").on(t.status, t.layer)],
);

/** Catatan harian penerapan mix desain per lapisan (badan/kepalaan). */
export const mixLogs = sqliteTable(
  "qc_mix_logs",
  {
    id: id(),
    workDate: text("work_date").notNull(),
    layer: text("layer").$type<MixLayer>().notNull(),
    product: text("product").notNull(),
    mixDesignId: text("mix_design_id"),
    approvedMaterials: text("approved_materials", { mode: "json" }).$type<MaterialLine[]>().notNull(),
    actualMaterials: text("actual_materials", { mode: "json" }).$type<MaterialLine[]>().notNull(),
    mixingCount: real("mixing_count"),
    boards: real("boards"),
    squareMeters: real("square_meters"),
    rejects: real("rejects"),
    /** Grade B (reject masih bisa dijual) dan belahan Hexagon setengah (buah, dari cetakan yang sama). */
    gradeB: real("grade_b"),
    halfPieces: real("half_pieces"),
    status: text("status").$type<CheckStatus>().notNull().default("sesuai"),
    notes: text("notes").notNull().default(""),
    reviewStatus: text("review_status").$type<ReviewStatus>().notNull().default("menunggu"),
    reviewNote: text("review_note"),
    createdBy: createdBy(),
    /** TTD "Diperiksa oleh" (manajer QC) saat disetujui. */
    managerSignedBy: integer("manager_signed_by"),
    managerSignedAt: integer("manager_signed_at", { mode: "timestamp" }),
    /** paving (Team Leader Paving) atau beton (QC Beton). */
    scope: text("scope").$type<QcScope>().notNull().default("paving"),
    /** Leader produksi (mix beton). */
    leader: text("leader"),
    ...created,
  },
  (t) => [index("qc_ml_date_idx").on(t.workDate, t.layer)],
);

/** Laporan "Hasil Uji Kuat Tekan Beton" (kepala laporan + komposisi campuran). */
export const strengthTests = sqliteTable(
  "qc_strength_tests",
  {
    id: id(),
    reportDate: text("report_date").notNull(),
    companyName: text("company_name").notNull().default(""),
    address: text("address").notNull().default(""),
    /** Mutu beton, mis. "K-350". */
    concreteGrade: text("concrete_grade").notNull(),
    addressedTo: text("addressed_to").notNull().default(""),
    composition: text("composition", { mode: "json" }).$type<MaterialLine[]>().notNull(),
    notes: text("notes").notNull().default(""),
    reviewStatus: text("review_status").$type<ReviewStatus>().notNull().default("menunggu"),
    reviewNote: text("review_note"),
    createdBy: createdBy(),
    /** TTD "Diperiksa Lab Pengujian" saat disetujui; setelah itu TTD "Mengetahui Pimpinan". */
    labSignedBy: integer("lab_signed_by"),
    labSignedAt: integer("lab_signed_at", { mode: "timestamp" }),
    leaderSignedBy: integer("leader_signed_by"),
    leaderSignedAt: integer("leader_signed_at", { mode: "timestamp" }),
    /** Kadar absorpsi hasil uji, teks bebas (padanan `strengthTests.absorption`). */
    absorption: text("absorption"),
    /** Absorpsi diambil dari sertifikat, bukan hasil uji sendiri (padanan `absorptionOnCertificate`). */
    absorptionOnCertificate: integer("absorption_on_certificate", { mode: "boolean" }).notNull().default(false),
    /** TTD pembuat benda uji (padanan `strengthTests.makerSignedBy/At`). */
    makerSignedBy: integer("maker_signed_by"),
    makerSignedAt: integer("maker_signed_at", { mode: "timestamp" }),
    /** paving (uji paving) atau beton (uji mutu beton precast & genteng oleh QC Beton). */
    scope: text("scope").$type<QcScope>().notNull().default("paving"),
    /** Uji R&D / percobaan (padanan `strengthTests.isRnd`): menu sendiri, tidak dihitung di Sasaran Mutu & tidak disarankan sebagai NCR. */
    isRnd: integer("is_rnd", { mode: "boolean" }).notNull().default(false),
    ...created,
  },
  (t) => [index("qc_st_date_idx").on(t.reportDate)],
);

export type PurchaseLetterItem = { name: string; quantity: number | null; unit: string | null; price: number | null; total: number | null; note: string | null };
/** Surat pesanan barang ke pemasok (eksternal) dari F-IB-10. Nomor 001/SP-IBP/XI/2026 per tahun; draft belum bernomor resmi. */
export const purchaseLetters = sqliteTable(
  "ops_purchase_letters",
  {
    id: id(),
    seq: integer("seq").notNull().default(0),
    number: text("number").notNull(),
    status: text("status").$type<"draft" | "final">().notNull().default("final"),
    letterDate: text("letter_date").notNull(),
    supplierName: text("supplier_name").notNull(),
    contactName: text("contact_name"),
    contactPhone: text("contact_phone"),
    supplierAddress: text("supplier_address"),
    items: text("items", { mode: "json" }).$type<PurchaseLetterItem[]>().notNull().default(sql`'[]'`),
    showPrices: integer("show_prices", { mode: "boolean" }).notNull().default(false),
    deliveryTo: text("delivery_to"),
    neededBy: text("needed_by"),
    receiverName: text("receiver_name"),
    receiverPhone: text("receiver_phone"),
    payment: text("payment"),
    paymentDays: integer("payment_days"),
    note: text("note"),
    isoKeys: text("iso_keys", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    signerId: integer("signer_id"),
    signerName: text("signer_name"),
    signerTitle: text("signer_title"),
    createdBy: createdBy(),
    createdByName: text("created_by_name"),
    ...created,
  },
  (t) => [uniqueIndex("ops_pl_number_uq").on(t.number), index("ops_pl_supplier_idx").on(t.supplierName)],
);

/** Absensi pekerja harian (PIC absensi): nama bebas, tugas, jenis upah, jam kerja & lembur, hasil borongan. Sopir tetap di jadwal sopir. */
export const workerPayTypes = ["harian", "jam", "borongan"] as const;
export const workerStatuses = ["hadir", "izin", "sakit", "alfa"] as const;
export const workerAttendance = sqliteTable(
  "ops_worker_attendance",
  {
    id: id(),
    workDate: text("work_date").notNull(),
    workerName: text("worker_name").notNull(),
    task: text("task"),
    payType: text("pay_type").$type<(typeof workerPayTypes)[number]>().notNull().default("harian"),
    status: text("status").$type<(typeof workerStatuses)[number]>().notNull().default("hadir"),
    startTime: text("start_time"),
    endTime: text("end_time"),
    hours: real("hours"),
    overtimeHours: real("overtime_hours"),
    output: real("output"),
    outputUnit: text("output_unit"),
    note: text("note"),
    createdBy: createdBy(),
    createdByName: text("created_by_name"),
    updatedByName: text("updated_by_name"),
    ...created,
  },
  (t) => [index("ops_wa_date_idx").on(t.workDate), index("ops_wa_name_idx").on(t.workerName, t.workDate)],
);

/** Waktu produksi terbuang (QC Beton): lama, alasan (sama seperti alasan produksi berhenti), area/produk. */
export const downtimes = sqliteTable(
  "qc_downtimes",
  {
    id: id(),
    workDate: text("work_date").notNull(),
    scope: text("scope").$type<QcScope>().notNull().default("beton"),
    area: text("area"),
    startTime: text("start_time"),
    endTime: text("end_time"),
    minutes: integer("minutes").notNull(),
    reasons: text("reasons", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    workersShort: integer("workers_short"),
    note: text("note").notNull().default(""),
    createdBy: createdBy(),
    createdByName: text("created_by_name"),
    ...created,
  },
  (t) => [index("qc_dt_date_idx").on(t.workDate, t.scope)],
);

/** Benda uji dalam satu laporan uji kuat tekan (tanggal buat/uji = teks YYYY-MM-DD). */
export const strengthSamples = sqliteTable(
  "qc_strength_samples",
  {
    id: id(),
    testId: text("test_id").notNull(),
    position: integer("position").notNull().default(0),
    sampleName: text("sample_name").notNull(),
    madeAt: text("made_at"),
    testedAt: text("tested_at"),
    weightKg: real("weight_kg"),
    areaCm2: real("area_cm2"),
    maxLoadKn: real("max_load_kn"),
    /** Kondisi permukaan benda uji, mis. "retak halus" (padanan `strengthTestSamples.surface`). */
    surface: text("surface"),
    batchCode: text("batch_code"),
  },
  (t) => [index("qc_ss_test_idx").on(t.testId)],
);

/* ---------------------------------------------------------------- Barang masuk & uji lumpur pasir */

export const receiptCategories = ["bahan_baku", "lainnya"] as const;
export type ReceiptCategory = (typeof receiptCategories)[number];
export const receiptStatuses = ["diterima", "ditolak"] as const;
export type ReceiptStatus = (typeof receiptStatuses)[number];
/** Pengantar: armada quarry/supplier, ekspedisi pihak ketiga, atau diambil sendiri (armada Istana Block). */
export const deliveryModes = ["quarry", "ekspedisi", "sendiri"] as const;
export type DeliveryMode = (typeof deliveryModes)[number];
/** Maksimal foto per barang masuk. */
export const MAX_RECEIPT_PHOTOS = 3;

/**
 * Log fisik barang yang datang di gerbang (satpam). TIDAK memposting stok; stok tetap lewat Pembelian di /akuntansi.
 * Penilaian: tier kualitas (QC), kecepatan kirim (kantor), harga (pimpinan).
 * Tier 1 Bagus, 2 Banyak brangkal, 3 Banyak lumpur, 4 Brangkal & lumpur. Kecepatan 1 Lambat/2 Standard/3 Cepat. Harga 1 Mahal/2 Sedang/3 Affordable.
 */
export const goodsReceipts = sqliteTable(
  "ops_goods_receipts",
  {
    id: id(),
    receivedAt: integer("received_at", { mode: "timestamp" }).notNull(),
    category: text("category").$type<ReceiptCategory>().notNull().default("bahan_baku"),
    itemName: text("item_name").notNull(),
    /** Tag rekap inventory, mis. "Pasir Cimalaka". */
    tag: text("tag"),
    supplier: text("supplier"),
    /** Asal tambang, mis. Cidadap. */
    quarry: text("quarry"),
    quantity: real("quantity"),
    unit: text("unit").notNull().default("m³"),
    vehiclePlate: text("vehicle_plate"),
    driverName: text("driver_name"),
    deliveryNoteNo: text("delivery_note_no"),
    deliveryMode: text("delivery_mode").$type<DeliveryMode>(),
    expeditionName: text("expedition_name"),
    /** Temuan satpam: banyak brangkal (batu besar) di muatan. */
    hasBrangkal: integer("has_brangkal", { mode: "boolean" }),
    status: text("status").$type<ReceiptStatus>().notNull().default("diterima"),
    /** Kunci R2 foto (folder penerimaan/), maks MAX_RECEIPT_PHOTOS. */
    photoKeys: text("photo_keys", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    notes: text("notes").notNull().default(""),
    tier: integer("tier"),
    qualityNote: text("quality_note"),
    qualityBy: integer("quality_by"),
    qualityAt: integer("quality_at", { mode: "timestamp" }),
    speedRating: integer("speed_rating"),
    deliveryNote: text("delivery_note"),
    deliveryBy: integer("delivery_by"),
    deliveryAt: integer("delivery_at", { mode: "timestamp" }),
    priceRating: integer("price_rating"),
    priceNote: text("price_note"),
    priceBy: integer("price_by"),
    priceAt: integer("price_at", { mode: "timestamp" }),
    /** Uji lumpur dilewati (skip): level kondisi lumpur, alasan, oleh siapa. Kosong = tidak di-skip. */
    testSkippedAt: integer("test_skipped_at", { mode: "timestamp" }),
    testSkipLevel: text("test_skip_level").$type<SkipLevel>(),
    testSkipReason: text("test_skip_reason"),
    testSkippedBy: integer("test_skipped_by"),
    testSkippedByName: text("test_skipped_by_name"),
    /** Kantor merapikan (settle) laporan cepat satpam: siapa & kapan (padanan `goodsReceipts.settledBy/At`). */
    settledBy: integer("settled_by"),
    settledByName: text("settled_by_name"),
    settledAt: integer("settled_at", { mode: "timestamp" }),
    /** Salinan JSON isian satpam sebelum dirapikan; kosong = belum pernah di-settle (padanan `goodsReceipts.original`). */
    original: text("original"),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [index("ops_gr_date_idx").on(t.receivedAt), index("ops_gr_item_idx").on(t.itemName)],
);

export const sandTestStatuses = ["draft", "selesai"] as const;
export type SandTestStatus = (typeof sandTestStatuses)[number];
/** Satuan pembacaan: ml (gelas ukur lab) atau cm (botol + penggaris); rasio kadar lumpur sama. */
export const readingUnits = ["ml", "cm"] as const;
export type ReadingUnit = (typeof readingUnits)[number];
export const sandDecisions = ["diterima", "ditolak", "diterima_bersyarat"] as const;
export type SandDecision = (typeof sandDecisions)[number];
/** Batas kadar lumpur (%): <= 5 bagus, <= 10 cukup, > 10 lewat batas. */
export const MAX_SILT_PERCENT = 10;

/**
 * Uji kadar lumpur pasir: kadar = lumpur / (pasir + lumpur) x 100. Draft = sedang mengendap (foto awal);
 * selesai = pembacaan + foto akhir + keputusan.
 */
export const sandTests = sqliteTable(
  "qc_sand_tests",
  {
    id: id(),
    receiptId: text("receipt_id"),
    status: text("status").$type<SandTestStatus>().notNull().default("selesai"),
    testedAt: integer("tested_at", { mode: "timestamp" }).notNull(),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    /** Sumber manual bila uji tidak terhubung ke barang masuk. */
    supplier: text("supplier"),
    quarry: text("quarry"),
    sandType: text("sand_type").notNull(),
    readingUnit: text("reading_unit").$type<ReadingUnit>().notNull().default("cm"),
    /** Tinggi endapan pasir & lumpur, dalam satuan readingUnit. */
    sandHeight: real("sand_height"),
    siltHeight: real("silt_height"),
    siltPercent: real("silt_percent"),
    maxSiltPercent: real("max_silt_percent").notNull().default(MAX_SILT_PERCENT),
    decision: text("decision").$type<SandDecision>(),
    startPhotoKey: text("start_photo_key"),
    photoKey: text("photo_key"),
    notes: text("notes").notNull().default(""),
    createdBy: createdBy(),
    completedBy: integer("completed_by"),
    /** TTD bertingkat Sekretaris -> Manager in charge -> Pimpinan (massal per daftar). Mengubah hasil mereset ketiganya. */
    secretaryAckBy: integer("secretary_ack_by"),
    secretaryAckAt: integer("secretary_ack_at", { mode: "timestamp" }),
    managerAckBy: integer("manager_ack_by"),
    managerAckAt: integer("manager_ack_at", { mode: "timestamp" }),
    leaderAckBy: integer("leader_ack_by"),
    leaderAckAt: integer("leader_ack_at", { mode: "timestamp" }),
    /** Riwayat "Ubah hasil": nilai lama + alasan (min. 5 huruf). */
    editHistory: text("edit_history", { mode: "json" }).$type<SandEdit[]>().notNull().default(sql`'[]'`),
    ...created,
  },
  (t) => [index("qc_sand_date_idx").on(t.testedAt), index("qc_sand_receipt_idx").on(t.receiptId), index("qc_sand_status_idx").on(t.status)],
);

/* ---------------------------------------------------------------- Kalender rapat/training */

/** pekerjaan / maintenance / cetakan = acara milik pekerjaan (iso_records kind "task"); diubah lewat pekerjaannya. */
export const calendarTypes = ["rapat", "training", "lainnya", "pekerjaan", "maintenance", "cetakan"] as const;
export type CalendarType = (typeof calendarTypes)[number];

export const calendarEvents = sqliteTable(
  "ops_calendar_events",
  {
    id: id(),
    title: text("title").notNull(),
    type: text("type").$type<CalendarType>().notNull().default("rapat"),
    startAt: integer("start_at", { mode: "timestamp" }).notNull(),
    endAt: integer("end_at", { mode: "timestamp" }),
    location: text("location").notNull().default(""),
    description: text("description").notNull().default(""),
    /** Pengingat: menit sebelum mulai, mis. [1440, 60]. */
    reminderMinutes: text("reminder_minutes", { mode: "json" }).$type<number[]>().notNull().default(sql`'[]'`),
    /** Acara berulang dibuat sebagai beberapa acara dengan seriesId sama. */
    seriesId: text("series_id"),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [index("ops_ce_start_idx").on(t.startAt), index("ops_ce_series_idx").on(t.seriesId)],
);

export const calendarParticipants = sqliteTable(
  "ops_calendar_participants",
  {
    id: id(),
    eventId: text("event_id").notNull(),
    userId: integer("user_id").notNull(),
    /** TTD hadir: diisi peserta sendiri (calendar.signAttendance). */
    attendanceSignedAt: integer("attendance_signed_at", { mode: "timestamp" }),
  },
  (t) => [uniqueIndex("ops_cp_event_user_uq").on(t.eventId, t.userId), index("ops_cp_user_idx").on(t.userId)],
);

/** Jadwal kirim pengingat (diproses cron tiap 5 menit); sentAt terisi setelah terkirim. */
export const calendarReminders = sqliteTable(
  "ops_calendar_reminders",
  {
    id: id(),
    eventId: text("event_id").notNull(),
    minutesBefore: integer("minutes_before").notNull(),
    remindAt: integer("remind_at", { mode: "timestamp" }).notNull(),
    sentAt: integer("sent_at", { mode: "timestamp" }),
  },
  (t) => [index("ops_cr_due_idx").on(t.sentAt, t.remindAt), index("ops_cr_event_idx").on(t.eventId)],
);

export type CalendarAttendee = { userId: number | null; name: string; present: boolean; score: string | null; note: string | null };
/** Lampiran hasil rapat; key = kunci R2 (folder kalender/). */
export type CalendarFile = { key: string; name: string; contentType: string; size: number };

/** Notulen rapat/training. Keputusan rapat disimpan sebagai baris F-IB-14 di iso_records (data._from = "event:<id>"). */
export const calendarResults = sqliteTable(
  "ops_calendar_results",
  {
    id: id(),
    eventId: text("event_id").notNull(),
    leader: text("leader").notNull().default(""),
    category: text("category").notNull().default(""),
    summary: text("summary").notNull().default(""),
    attendees: text("attendees", { mode: "json" }).$type<CalendarAttendee[]>().notNull().default(sql`'[]'`),
    guests: text("guests").notNull().default(""),
    durationHours: real("duration_hours"),
    evaluation: text("evaluation").notNull().default(""),
    notes: text("notes").notNull().default(""),
    files: text("files", { mode: "json" }).$type<CalendarFile[]>().notNull().default(sql`'[]'`),
    filledBy: integer("filled_by"),
    filledByName: text("filled_by_name"),
    ...created,
  },
  (t) => [uniqueIndex("ops_cres_event_uq").on(t.eventId)],
);

/* ---------------------------------------------------------------- Rekap ISO */

/**
 * record = baris form yang diisi langsung; supplement = kolom pelengkap untuk baris dari data aplikasi
 * (sourceKey mis. "order:<id>"); task = pekerjaan open dengan penanggung jawab (lib/ops/iso-tasks); objective = angka Sasaran Mutu F-IB-16 per bulan (sourceKey "YYYY-MM:no").
 */
export const isoRecordKinds = ["record", "supplement", "objective", "task"] as const;
export type IsoRecordKind = (typeof isoRecordKinds)[number];
export type IsoValues = Record<string, string | number | null>;

export const isoRecords = sqliteTable(
  "iso_records",
  {
    id: id(),
    formCode: text("form_code").notNull(),
    kind: text("kind").$type<IsoRecordKind>().notNull().default("record"),
    /** Tanggal form (YYYY-MM-DD WIB) yang dibaca rekap per periode. */
    recordDate: text("record_date").notNull(),
    sourceKey: text("source_key"),
    /** Nomor dokumen, mis. NCR-2026-001. */
    number: text("number"),
    data: text("data", { mode: "json" }).$type<IsoValues>().notNull(),
    /** Riwayat nilai lama (mis. tanggal kalibrasi sebelumnya pada F-IB-06). */
    history: text("history", { mode: "json" }).$type<{ at: string; by: string; values: IsoValues }[]>().notNull().default(sql`'[]'`),
    createdBy: createdBy(),
    createdByName: text("created_by_name"),
    updatedByName: text("updated_by_name"),
    ...created,
  },
  (t) => [index("iso_form_date_idx").on(t.formCode, t.kind, t.recordDate), uniqueIndex("iso_form_source_uq").on(t.formCode, t.sourceKey)],
);

/* ================================================================================================
 * Setara app live (migrasi 0006): Rekap Pelanggan, stok opname & cat genteng (gabung ke stok web),
 * grade/adukan cor/spesifikasi produk, skip & TTD uji lumpur, koreksi jam tiba, TTD hadir kalender.
 * Kontrak untuk subagen fitur: lihat rekonstruksi-app-live/fondasi-setara.md.
 * ============================================================================================== */

/** Kelompok barang jadi (kunci "line" app live). Genteng/paving/buis dst. Dipakai fin_items.production_line & qc_product_specs.line. */
export const productLines = ["paving", "genteng", "buis", "tutup_buis", "kanstin", "uditch", "tutup_uditch", "greffel", "grass", "lainnya"] as const;
export type ProductLine = (typeof productLines)[number];
/** Metode Buis Beton. */
export const productionMethods = ["tumbuk", "cor", "tulangan"] as const;
export type ProductionMethod = (typeof productionMethods)[number];
/** Skip uji lumpur: kondisi lumpur yang diperkirakan tanpa uji. */
export const skipLevels = ["tidak", "sedikit", "sedang"] as const;
export type SkipLevel = (typeof skipLevels)[number];
export type SandEdit = {
  at: number;
  by: number | null;
  reason: string;
  old: { readingUnit: string; sandHeight: number | null; siltHeight: number | null; siltPercent: number | null; decision: string | null };
};

/* ---------------------------------------------------------------- Rekap Pelanggan */

export const leadStatuses = ["membeli", "follow_up", "tidak_membeli"] as const;
export type LeadStatus = (typeof leadStatuses)[number];
export const leadSources = ["Google Ads", "WhatsApp", "Instagram / Facebook", "Datang langsung", "Telepon", "Referensi", "Pelanggan lama", "Lainnya"] as const;
/** Alasan tidak membeli (kode tersimpan di ops_customer_leads.reasons). */
export const leadReasons = ["harga_mahal", "min_order", "luar_provinsi", "tidak_ada_info", "tidak_tersedia"] as const;
export type LeadReason = (typeof leadReasons)[number];
export const leadFeedbacks = ["puas", "komplain"] as const;
export type LeadFeedback = (typeof leadFeedbacks)[number];
export const getbackResults = ["puas", "tidak_puas"] as const;
export type GetbackResult = (typeof getbackResults)[number];

/**
 * Konsumen yang bertanya/membeli (iklan Google Ads dan sumber lain) + penilaian pembeli. Terpisah dari fin_contacts:
 * contact_id hanya tautan opsional ke pelanggan web. Baris impor Excel hanya presisi bulan (contact_date = tanggal 1).
 * import_key unik ("YYYY-MM|NO|nama") menjaga impor ulang tidak dobel dan tidak menimpa penilaian.
 */
export const customerLeads = sqliteTable(
  "ops_customer_leads",
  {
    id: id(),
    /** YYYY-MM-DD WIB. */
    contactDate: text("contact_date").notNull(),
    source: text("source").notNull().default("Google Ads"),
    name: text("name").notNull(),
    phone: text("phone"),
    address: text("address"),
    product: text("product"),
    status: text("status").$type<LeadStatus>().notNull().default("follow_up"),
    /** Rupiah; hanya bermakna untuk status membeli. */
    saleValue: integer("sale_value"),
    priceNett: integer("price_nett"),
    priceOffer: integer("price_offer"),
    reasons: text("reasons", { mode: "json" }).$type<LeadReason[]>().notNull().default(sql`'[]'`),
    notes: text("notes"),
    /** Bintang 1-5 (null = belum dinilai). */
    ratingService: integer("rating_service"),
    ratingQuality: integer("rating_quality"),
    ratingSpeed: integer("rating_speed"),
    ratingNote: text("rating_note"),
    ratedBy: integer("rated_by"),
    ratedAt: integer("rated_at", { mode: "timestamp" }),
    feedback: text("feedback").$type<LeadFeedback>(),
    complaintDate: text("complaint_date"),
    complaintNote: text("complaint_note"),
    getbackDate: text("getback_date"),
    getbackNote: text("getback_note"),
    getbackResult: text("getback_result").$type<GetbackResult>(),
    getbackBy: integer("getback_by"),
    /** Tautan opsional ke pelanggan web (fin_contacts.id). */
    contactId: text("contact_id"),
    importKey: text("import_key"),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [
    index("ops_cl_date_idx").on(t.contactDate),
    index("ops_cl_status_idx").on(t.status, t.contactDate),
    uniqueIndex("ops_cl_import_uq").on(t.importKey),
    index("ops_cl_contact_idx").on(t.contactId),
  ],
);

/* ---------------------------------------------------------------- Stok opname & cat genteng (gabung ke stok web) */

/**
 * Dokumen stok opname. Saat disimpan, tiap baris yang selisih menghasilkan SATU inv_adjustments (count_id terisi)
 * + inv_stock_moves "penyesuaian" + jurnal "penyesuaian" (mekanisme stok/penyesuaian web). Tidak ada tabel stok kedua.
 * Stok sistem pada counted_at disimpan di baris (system_qty) sebagai bukti.
 */
export const stockCounts = sqliteTable(
  "inv_counts",
  {
    id: id(),
    number: text("number").notNull(),
    /** Tanggal bisnis (WIB) = tanggal penyesuaian yang diposting. */
    date: text("date").notNull(),
    /** Waktu hitung fisik (datetime). */
    countedAt: integer("counted_at", { mode: "timestamp" }).notNull(),
    note: text("note").notNull().default(""),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [uniqueIndex("inv_counts_number_uq").on(t.number), index("inv_counts_date_idx").on(t.date)],
);

export const stockCountLines = sqliteTable(
  "inv_count_lines",
  {
    id: id(),
    countId: text("count_id").notNull(),
    itemId: text("item_id").notNull(),
    /** Stok sistem saat disimpan. */
    systemQty: real("system_qty").notNull(),
    /** Jumlah fisik. diff = counted - system (diff 0: tidak ada penyesuaian). */
    countedQty: real("counted_qty").notNull(),
  },
  (t) => [index("inv_cl_count_idx").on(t.countId), index("inv_cl_item_idx").on(t.itemId)],
);

/**
 * Konversi barang 1:1 (cat genteng: natural -> hitam/merah). Memposting 2 inv_stock_moves source "konversi"
 * (keluar from_item, masuk to_item; nilai keluar = harga pokok rata-rata, nilai masuk = sama). Tanpa jurnal bila
 * kedua barang berakun persediaan sama (barang_jadi); tidak menambah "produksi".
 */
export const conversions = sqliteTable(
  "inv_conversions",
  {
    id: id(),
    number: text("number").notNull(),
    date: text("date").notNull(),
    /** Waktu kejadian (datetime-local) untuk riwayat. */
    movedAt: integer("moved_at", { mode: "timestamp" }).notNull(),
    fromItemId: text("from_item_id").notNull(),
    toItemId: text("to_item_id").notNull(),
    qty: real("qty").notNull(),
    note: text("note").notNull().default(""),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [uniqueIndex("inv_conv_number_uq").on(t.number), index("inv_conv_date_idx").on(t.date), index("inv_conv_from_idx").on(t.fromItemId), index("inv_conv_to_idx").on(t.toItemId)],
);

/* ---------------------------------------------------------------- Produksi: adukan cor bersama & spesifikasi produk */

/** Satu adukan semen untuk beberapa produk (Buis cor/tulangan, U-Ditch, Kanstin): tiap produk satu inv_productions.batch_id = id ini. */
export const productionBatches = sqliteTable(
  "inv_production_batches",
  {
    id: id(),
    date: text("date").notNull(),
    /** Total sak semen adukan ini (dicatat sekali di sini). */
    cementBags: real("cement_bags").notNull(),
    leader: text("leader"),
    note: text("note").notNull().default(""),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [index("inv_pb_date_idx").on(t.date)],
);

/** Spesifikasi & berat tiap ukuran/tipe produk; jadi pilihan di form produksi. line=buis: variant = metode. */
export const productSpecs = sqliteTable(
  "qc_product_specs",
  {
    id: id(),
    line: text("line").$type<ProductLine>().notNull(),
    name: text("name").notNull(),
    variant: text("variant"),
    weightKg: real("weight_kg"),
    /** Pasangan nama-nilai, mis. { Mutu: "K-350", Tebal: "70 mm" }. */
    specs: text("specs", { mode: "json" }).$type<Record<string, string>>().notNull().default(sql`'{}'`),
    notes: text("notes").notNull().default(""),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    /** Opsional: barang web (fin_items.id) yang dipakai produksi untuk spesifikasi ini. */
    itemId: text("item_id"),
    /** Kunci R2 foto spesifikasi (folder spesifikasi/); padanan `productSpecs.photoUrl`. */
    photoKey: text("photo_key"),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [index("qc_ps_line_idx").on(t.line, t.name), index("qc_ps_item_idx").on(t.itemId)],
);
/**
 * Slip gaji karyawan (padanan `payslips` app lama). earnings/deductions = JSON array baris
 * { quantity?, description, amount? }; totalnya dihitung di halaman.
 */
export const payslips = sqliteTable(
  "ops_payslips",
  {
    id: id(),
    employeeName: text("employee_name").notNull(),
    slipDate: text("slip_date").notNull(),
    earnings: text("earnings", { mode: "json" }).$type<Record<string, unknown>[]>().notNull(),
    deductions: text("deductions", { mode: "json" }).$type<Record<string, unknown>[]>().notNull(),
    payKind: text("pay_kind"),
    periodFrom: text("period_from"),
    periodTo: text("period_to"),
    /** Dibayar lewat cash / transfer. */
    payMethod: text("pay_method"),
    kasbonNote: text("kasbon_note"),
    note: text("note"),
    signerId: integer("signer_id"),
    signerName: text("signer_name"),
    /** Unit pemilik slip: ib (Keuangan IB) atau uditch (Anak Perusahaan, dibayar dari saldo Lina). */
    unit: text("unit").notNull().default("ib"),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [index("ops_payslips_date_idx").on(t.slipDate)],
);

/** Surat jalan (padanan `deliveryNotes` app lama). items = JSON baris barang. */
export const deliveryNotes = sqliteTable(
  "ops_delivery_notes",
  {
    id: id(),
    issuer: text("issuer").notNull().default("ib"),
    seq: integer("seq").notNull().default(0),
    number: text("number").notNull(),
    noteDate: text("note_date").notNull(),
    poNumber: text("po_number"),
    terms: text("terms"),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone"),
    address: text("address"),
    note: text("note"),
    items: text("items", { mode: "json" }).$type<Record<string, unknown>[]>().notNull(),
    driverName: text("driver_name"),
    plate: text("plate"),
    driverId: text("driver_id"),
    vehicleId: text("vehicle_id"),
    orderId: text("order_id"),
    orderPoNumber: text("order_po_number"),
    isInternal: integer("is_internal", { mode: "boolean" }).notNull().default(false),
    pickup: integer("pickup", { mode: "boolean" }).notNull().default(false),
    signerId: integer("signer_id"),
    signerName: text("signer_name"),
    createdBy: createdBy(),
    createdByName: text("created_by_name"),
    ...created,
  },
  (t) => [index("ops_dn_date_idx2").on(t.noteDate)],
);

/** DO toko / material (tempo) — 10/12/2026. items: quantity 0 = tanpa batas, price 0 = harga belum ditentukan. */
export type DeliveryOrderLine = { name: string; unit: string; quantity: number; price: number; itemId?: string };
export const deliveryOrders = sqliteTable(
  "ops_delivery_orders",
  {
    id: id(),
    number: text("number").notNull(),
    doDate: text("do_date").notNull(),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone"),
    address: text("address"),
    terms: text("terms"),
    items: text("items", { mode: "json" }).$type<DeliveryOrderLine[]>().notNull().default(sql`'[]'`),
    note: text("note"),
    status: text("status").$type<"aktif" | "selesai" | "batal">().notNull().default("aktif"),
    createdBy: createdBy(),
    createdByName: text("created_by_name"),
    ...created,
  },
  (t) => [uniqueIndex("ops_do_number_uq").on(t.number)],
);

/** Penawaran harga (padanan `quotations`). items/terms = JSON. */
export const quotations = sqliteTable(
  "ops_quotations",
  {
    id: id(),
    seq: integer("seq").notNull().default(0),
    number: text("number").notNull(),
    quoteDate: integer("quote_date", { mode: "timestamp" }).notNull(),
    projectName: text("project_name"),
    projectCity: text("project_city"),
    customerName: text("customer_name").notNull(),
    customerAddress: text("customer_address"),
    customerPhone: text("customer_phone"),
    attnName: text("attn_name"),
    attnPhone: text("attn_phone"),
    work: text("work"),
    location: text("location"),
    items: text("items", { mode: "json" }).$type<Record<string, unknown>[]>().notNull(),
    terms: text("terms", { mode: "json" }).$type<Record<string, unknown>[]>().notNull(),
    bankName: text("bank_name"),
    bankAccount: text("bank_account"),
    signerId: integer("signer_id"),
    signerName: text("signer_name"),
    signerTitle: text("signer_title"),
    customerSignTitle: text("customer_sign_title"),
    status: text("status").notNull().default("draft"),
    createdBy: createdBy(),
    createdByName: text("created_by_name"),
    ...created,
  },
  (t) => [index("ops_quot_date_idx2").on(t.quoteDate)],
);

/** Faktur penjualan (padanan `invoices` app lama; BUKAN fin_invoices yang faktur pembelian). */
export const salesInvoices = sqliteTable(
  "ops_sales_invoices",
  {
    id: id(),
    seq: integer("seq").notNull().default(0),
    number: text("number").notNull(),
    invoiceDate: integer("invoice_date", { mode: "timestamp" }).notNull(),
    quotationId: text("quotation_id"),
    orderId: text("order_id"),
    orderPoNumber: text("order_po_number"),
    customerName: text("customer_name").notNull(),
    customerAddress: text("customer_address"),
    customerPhone: text("customer_phone"),
    poNumber: text("po_number"),
    items: text("items", { mode: "json" }).$type<Record<string, unknown>[]>().notNull(),
    shipments: text("shipments", { mode: "json" }).$type<unknown[]>().notNull(),
    ppnPercent: real("ppn_percent").notNull().default(0),
    downPaymentPercent: real("down_payment_percent"),
    downPaymentAmount: real("down_payment_amount"),
    /** Diskon keseluruhan (07/12/2026): persen dari subtotal, atau nominal Rp. */
    discountPercent: real("discount_percent"),
    discountAmount: real("discount_amount"),
    note: text("note"),
    bankName: text("bank_name"),
    bankAccount: text("bank_account"),
    signerId: integer("signer_id"),
    signerName: text("signer_name"),
    status: text("status").notNull().default("draft"),
    paidAmount: real("paid_amount"),
    paidAt: integer("paid_at", { mode: "timestamp" }),
    paymentMethod: text("payment_method"),
    paymentNote: text("payment_note"),
    paidByName: text("paid_by_name"),
    /** Riwayat pembayaran (DP 1, DP 2, ..., pelunasan); paidAmount = jumlah semuanya. paidAt = ISO. */
    payments: text("payments", { mode: "json" }).$type<{ amount: number; paidAt: string; method?: string | null; note?: string | null; byName?: string | null }[]>(),
    /** Pengajuan pembayaran termin (20/12/2026, migrasi 0044): termin ke-2 dst., persen diatur. Termin 1 = uang muka kecuali diganti. */
    termins: text("termins", { mode: "json" }).$type<{ no: number; percent: number | null; amount: number; requestedAt: string; label?: string | null; note?: string | null; byName?: string | null }[]>().notNull().default(sql`'[]'`),
    issuer: text("issuer").notNull().default("ib"),
    driverName: text("driver_name"),
    plate: text("plate"),
    route: text("route"),
    shipDate: text("ship_date"),
    /** Pending Order (09/12/2026): ditandai "Orderan selesai" oleh kantor (keluar dari Pending Order). */
    orderDoneAt: integer("order_done_at", { mode: "timestamp" }),
    orderDoneByName: text("order_done_by_name"),
    orderDoneNote: text("order_done_note"),
    createdBy: createdBy(),
    createdByName: text("created_by_name"),
    ...created,
  },
  (t) => [index("ops_sinv_date_idx2").on(t.invoiceDate)],
);

/** Biaya perjalanan/perbaikan armada (padanan `fleetExpenses`). photo_keys = JSON. */
export const fleetExpenses = sqliteTable(
  "ops_fleet_expenses",
  {
    id: id(),
    entryDate: text("entry_date").notNull(),
    vehicleId: text("vehicle_id"),
    vehicleLabel: text("vehicle_label"),
    driverName: text("driver_name"),
    kind: text("kind").notNull(),
    item: text("item").notNull().default(""),
    qty: real("qty"),
    price: real("price"),
    total: real("total").notNull().default(0),
    shop: text("shop"),
    mechanic: text("mechanic"),
    place: text("place"),
    destination: text("destination"),
    payment: text("payment"),
    fund: text("fund").notNull().default("ib"),
    note: text("note"),
    party: text("party"),
    photoKeys: text("photo_keys", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    approvalStatus: text("approval_status").notNull().default("menunggu"),
    approvedBy: integer("approved_by"),
    approvedByName: text("approved_by_name"),
    approvedAt: integer("approved_at", { mode: "timestamp" }),
    approvalNote: text("approval_note"),
    subcategory: text("subcategory"),
    tripRef: text("trip_ref"),
    dueDate: text("due_date"),
    tempoPaidAt: integer("tempo_paid_at", { mode: "timestamp" }),
    tempoPaidByName: text("tempo_paid_by_name"),
    tempoRemindedOn: text("tempo_reminded_on"),
    sourceKey: text("source_key"),
    createdBy: createdBy(),
    createdByName: text("created_by_name"),
    updatedByName: text("updated_by_name"),
    ...created,
  },
  (t) => [index("ops_fleet_exp_date_idx2").on(t.entryDate)],
);

/** Perpindahan stok antar kunci gudang (padanan `stockTransfers`), mis. cat natural -> warna. */
export const transfers = sqliteTable(
  "inv_transfers",
  {
    id: id(),
    kind: text("kind").notNull(),
    fromKey: text("from_key").notNull(),
    toKey: text("to_key").notNull(),
    qty: real("qty").notNull(),
    movedAt: integer("moved_at", { mode: "timestamp" }).notNull(),
    note: text("note").notNull().default(""),
    movedByName: text("moved_by_name"),
    photoKeys: text("photo_keys", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    leader: text("leader"),
    target: real("target"),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [index("inv_transfers_moved_idx2").on(t.movedAt)],
);

/** Target produksi per kunci barang (padanan `productionTargets`); history = JSON. */
export const productionTargets = sqliteTable("inv_production_targets", {
  key: text("key").primaryKey(),
  label: text("label").notNull(),
  unit: text("unit").notNull(),
  target: real("target").notNull(),
  setBy: integer("set_by"),
  setByName: text("set_by_name"),
  setAt: integer("set_at", { mode: "timestamp" }).notNull(),
  history: text("history", { mode: "json" }).$type<unknown[]>().notNull().default(sql`'[]'`),
});

/** Alasan target produksi tidak tercapai (padanan `productionTargetReasons`). */
export const productionTargetReasons = sqliteTable(
  "inv_production_target_reasons",
  {
    id: id(),
    key: text("key").notNull(),
    workDate: text("work_date").notNull(),
    label: text("label").notNull(),
    target: real("target").notNull(),
    actual: real("actual").notNull(),
    reason: text("reason").notNull(),
    createdBy: createdBy(),
    createdByName: text("created_by_name"),
    createdAt: integer("created_at", { mode: "timestamp" }),
  },
  (t) => [index("inv_pt_reason_idx2").on(t.key, t.workDate)],
);

/** Buku kas proyek uditch (padanan `uditchEntries`): masuk/keluar per akun. */
export const uditchEntries = sqliteTable(
  "ops_uditch_entries",
  {
    id: id(),
    entryDate: text("entry_date").notNull(),
    account: text("account").notNull(),
    direction: text("direction").notNull(),
    item: text("item").notNull().default(""),
    qty: real("qty"),
    party: text("party"),
    price: real("price"),
    total: real("total").notNull().default(0),
    category: text("category"),
    note: text("note"),
    remark: text("remark"),
    pic: text("pic"),
    sourceKey: text("source_key"),
    createdBy: createdBy(),
    createdByName: text("created_by_name"),
    updatedByName: text("updated_by_name"),
    ...created,
  },
  (t) => [index("ops_uditch_date_idx2").on(t.entryDate)],
);

/** Buku kas IBN (CV. Istana Bangun Nusantara), terpisah dari U-Ditch: Kas Masuk / Kas Keluar per akun IBN (lib/ops/ibnCash.ts). */
export const ibnCash = sqliteTable(
  "ops_ibn_cash",
  {
    id: id(),
    entryDate: text("entry_date").notNull(),
    account: text("account").notNull().default("kas_ibn"),
    direction: text("direction").notNull(),
    akun: text("akun"),
    item: text("item").notNull().default(""),
    party: text("party"),
    pic: text("pic"),
    total: real("total").notNull().default(0),
    note: text("note"),
    /** Baris hijau di Excel lama: uang service kendaraan. */
    service: integer("service", { mode: "boolean" }).notNull().default(false),
    /** Log service (akun 5-203): mobil, jenis biaya jasa / belanja / campuran, dibayar / TF ke siapa. */
    vehicle: text("vehicle"),
    serviceKind: text("service_kind"),
    repairer: text("repairer"),
    sourceKey: text("source_key"),
    /** Urutan dalam satu tanggal (nomor baris Excel / urutan input). */
    sort: integer("sort").notNull().default(0),
    createdBy: createdBy(),
    createdByName: text("created_by_name"),
    updatedByName: text("updated_by_name"),
    ...created,
  },
  (t) => [index("ops_ibn_cash_date_idx").on(t.entryDate, t.sort), index("ops_ibn_cash_akun_idx").on(t.akun), uniqueIndex("ops_ibn_cash_source_uq").on(t.sourceKey)],
);

/** Jadwal ketersediaan sopir per hari (padanan `driverSchedules`). */
export const driverSchedules = sqliteTable(
  "ops_driver_schedules",
  {
    id: id(),
    driverId: text("driver_id").notNull(),
    day: text("day").notNull(),
    status: text("status").notNull(),
    untilTime: text("until_time"),
    note: text("note"),
    setBy: integer("set_by"),
    setByName: text("set_by_name"),
    ...created,
  },
  (t) => [uniqueIndex("ops_driver_sched_uq2").on(t.driverId, t.day)],
);

/** Rencana pesanan (padanan `plannedOrders`): belum jadi PO. items = JSON. */
export const plannedOrders = sqliteTable(
  "ops_planned_orders",
  {
    id: id(),
    customerName: text("customer_name").notNull(),
    project: text("project"),
    expectedDate: integer("expected_date", { mode: "timestamp" }).notNull(),
    items: text("items", { mode: "json" }).$type<Record<string, unknown>[]>().notNull(),
    note: text("note"),
    status: text("status").notNull().default("rencana"),
    quotationId: text("quotation_id"),
    createdBy: createdBy(),
    createdByName: text("created_by_name"),
    ...created,
  },
  (t) => [index("ops_planned_date_idx2").on(t.expectedDate)],
);

/** Arsip produksi yang dihapus beserta alasannya (padanan `productionDeletions`). */
export const productionDeletions = sqliteTable(
  "inv_production_deletions",
  {
    id: id(),
    kind: text("kind").notNull(),
    refId: text("ref_id"),
    workDate: text("work_date"),
    label: text("label").notNull(),
    qty: real("qty"),
    unit: text("unit"),
    snapshot: text("snapshot", { mode: "json" }).$type<Record<string, unknown>>().notNull().default(sql`'{}'`),
    reason: text("reason"),
    deletedBy: integer("deleted_by"),
    deletedByName: text("deleted_by_name"),
    deletedAt: integer("deleted_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [index("inv_prod_del_at_idx2").on(t.deletedAt)],
);

/** Buku keluar-masuk kendaraan di gerbang (padanan `vehicleTrips`). */
export const vehicleTrips = sqliteTable(
  "ops_vehicle_trips",
  {
    id: id(),
    deliveryId: text("delivery_id"),
    vehicleId: text("vehicle_id"),
    plate: text("plate"),
    driverId: text("driver_id"),
    driverName: text("driver_name"),
    purpose: text("purpose").notNull().default("lain"),
    cargo: text("cargo"),
    destination: text("destination"),
    note: text("note"),
    outAt: integer("out_at", { mode: "timestamp" }),
    inAt: integer("in_at", { mode: "timestamp" }),
    outByName: text("out_by_name"),
    inByName: text("in_by_name"),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [uniqueIndex("ops_vt_delivery_uq").on(t.deliveryId), index("ops_vt_out_idx").on(t.outAt)],
);

/** Kasbon karyawan/sopir: kind = kasbon | bayar (padanan `kasbonEntries`). */
export const kasbonEntries = sqliteTable(
  "ops_kasbon_entries",
  {
    id: id(),
    employeeName: text("employee_name").notNull(),
    entryDate: text("entry_date").notNull(),
    kind: text("kind").notNull(),
    amount: real("amount").notNull(),
    note: text("note"),
    createdBy: createdBy(),
    createdByName: text("created_by_name"),
    createdAt: integer("created_at", { mode: "timestamp" }),
    /** Kategori kasbon: utama / bulanan / mingguan (potongan slip gaji). */
    category: text("category"),
    /** Diberikan lewat cash / transfer. */
    payMethod: text("pay_method"),
    /** Sumber dana: ib = dana PT, kosong = Dana Cepi (kasbon sopir). */
    fundedBy: text("funded_by"),
    payslipId: text("payslip_id"),
    /** Kasbon sopir (Ekspedisi, dicatat PIC Kendaraan) dipisah dari kasbon karyawan pabrik (Keuangan). */
    isDriver: integer("is_driver", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [index("ops_kasbon_name_idx").on(t.employeeName, t.entryDate)],
);

/** Dana masuk kas PIC kendaraan (padanan `fleetCash`). */
export const fleetCash = sqliteTable(
  "ops_fleet_cash",
  {
    id: id(),
    entryDate: text("entry_date").notNull(),
    amount: real("amount").notNull(),
    source: text("source"),
    note: text("note"),
    /** Jalur dana masuk: setoran (kantor, operasional) | pinjaman_ib (→ Piutang Cepi) | pinjaman_lain (→ hutang Ekspedisi). */
    kind: text("kind").notNull().default("setoran"),
    /** Catatan pasangan: id ops_cepi_loans (pinjaman_ib) atau id ops_uditch_debts (pinjaman_lain). */
    linkId: text("link_id"),
    createdBy: createdBy(),
    createdByName: text("created_by_name"),
    createdAt: integer("created_at", { mode: "timestamp" }),
  },
  (t) => [index("ops_fleet_cash_date_idx").on(t.entryDate)],
);

/** Piutang PIC kendaraan: pinjam | bayar (padanan `cepiLoans`). */
export const cepiLoans = sqliteTable(
  "ops_cepi_loans",
  {
    id: id(),
    entryDate: text("entry_date").notNull(),
    kind: text("kind").notNull(),
    amount: real("amount").notNull(),
    method: text("method"),
    note: text("note"),
    createdBy: createdBy(),
    createdByName: text("created_by_name"),
    createdAt: integer("created_at", { mode: "timestamp" }),
  },
  (t) => [index("ops_cepi_loans_date_idx").on(t.entryDate)],
);

export type Account = typeof accounts.$inferSelect;
export type Contact = typeof contacts.$inferSelect;
export type Item = typeof items.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type OrderLine = typeof orderLines.$inferSelect;
export type Delivery = typeof deliveries.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
export type Bill = typeof bills.$inferSelect;
export type Journal = typeof journals.$inferSelect;
export type JournalLine = typeof journalLines.$inferSelect;

/* ---------------------------------------------------------------- Tutup buku (migrasi 0027) */

/**
 * Catatan tutup buku per periode (bulan). Kunci transaksi tetap memakai pengaturan fin_lock_date; tabel ini menyimpan
 * siapa/kapan/alasan, hasil analisa, dan potret angka saat ditutup (untuk audit). Buka kembali tidak menghapus baris:
 * status menjadi 'dibuka' beserta alasannya; menutup ulang membuat baris baru (versi berikutnya).
 */
export const periodCloses = sqliteTable(
  "fin_period_closes",
  {
    id: id(),
    /** yyyy-mm */
    period: text("period").notNull(),
    periodStart: text("period_start").notNull(),
    periodEnd: text("period_end").notNull(),
    status: text("status").$type<"ditutup" | "dibuka">().notNull().default("ditutup"),
    /** Tanggal kunci sebelum ditutup (dipulihkan saat dibuka kembali). */
    lockBefore: text("lock_before").notNull().default(""),
    issues: integer("issues").notNull().default(0),
    warnings: integer("warnings").notNull().default(0),
    /** Catatan / alasan tetap menutup walau ada masalah. */
    note: text("note").notNull().default(""),
    /** Potret JSON: ringkasan, hasil analisa, neraca saldo, stok, umur piutang/hutang. */
    snapshot: text("snapshot").notNull().default("{}"),
    closedBy: integer("closed_by"),
    closedByName: text("closed_by_name").notNull().default(""),
    closedAt: integer("closed_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
    reopenedBy: integer("reopened_by"),
    reopenedByName: text("reopened_by_name"),
    reopenedAt: integer("reopened_at", { mode: "timestamp" }),
    reopenReason: text("reopen_reason"),
  },
  (t) => [index("fin_period_closes_period_idx").on(t.period, t.closedAt)],
);
export type PeriodClose = typeof periodCloses.$inferSelect;

/* ---------------------------------------------------------------- Rekonsiliasi bank (migrasi 0019) */

/** Baris mutasi rekening koran (impor BCA/CSV/Excel). amount: + masuk (kredit di bank), − keluar. */
export const bankLines = sqliteTable(
  "fin_bank_lines",
  {
    id: id(),
    accountId: text("account_id").notNull(),
    date: text("date").notNull(),
    description: text("description").notNull().default(""),
    amount: integer("amount").notNull(),
    balance: integer("balance"),
    /** Kunci anti-dobel saat impor ulang file yang sama. */
    fingerprint: text("fingerprint").notNull(),
    importId: text("import_id"),
    /** Baris jurnal (fin_journal_lines) rekening ini yang cocok. */
    matchedLineId: text("matched_line_id"),
    matchedAt: integer("matched_at", { mode: "timestamp" }),
    matchedBy: integer("matched_by"),
    note: text("note").notNull().default(""),
    createdBy: createdBy(),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  },
  (t) => [uniqueIndex("fin_bank_lines_fp_uq").on(t.accountId, t.fingerprint), index("fin_bank_lines_acc_idx").on(t.accountId, t.date)],
);

/** Rekonsiliasi yang sudah diselesaikan per rekening per akhir periode. */
export const bankRecons = sqliteTable(
  "fin_bank_recons",
  {
    id: id(),
    accountId: text("account_id").notNull(),
    periodEnd: text("period_end").notNull(),
    statementBalance: integer("statement_balance").notNull(),
    bookBalance: integer("book_balance").notNull(),
    note: text("note").notNull().default(""),
    createdBy: createdBy(),
    createdByName: text("created_by_name"),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  },
  (t) => [uniqueIndex("fin_bank_recons_uq").on(t.accountId, t.periodEnd)],
);

/* ---------------------------------------------------------------- Harta tetap & anggaran */

export const assetCategories = ["tanah", "bangunan", "mesin", "kendaraan", "inventaris", "lain"] as const;
export type AssetCategory = (typeof assetCategories)[number];
export const depreciationMethods = ["garis_lurus", "saldo_menurun", "tidak_disusutkan"] as const;
export type DepreciationMethod = (typeof depreciationMethods)[number];

export const fixedAssets = sqliteTable(
  "fin_fixed_assets",
  {
    id: id(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    category: text("category").$type<AssetCategory>().notNull(),
    assetAccountId: text("asset_account_id").notNull(),
    accumAccountId: text("accum_account_id"),
    expenseAccountId: text("expense_account_id"),
    acquiredDate: text("acquired_date").notNull(),
    /** Bulan pertama disusutkan (yyyy-mm-01). */
    startDate: text("start_date").notNull(),
    cost: integer("cost").notNull(),
    salvage: integer("salvage").notNull().default(0),
    lifeMonths: integer("life_months").notNull().default(0),
    method: text("method").$type<DepreciationMethod>().notNull().default("garis_lurus"),
    /** Akumulasi penyusutan yang sudah terjadi sebelum dicatat di web (mis. dari Zahir), per opening_date. */
    openingAccum: integer("opening_accum").notNull().default(0),
    openingDate: text("opening_date"),
    location: text("location").notNull().default(""),
    disposedDate: text("disposed_date"),
    disposalNote: text("disposal_note").notNull().default(""),
    note: text("note").notNull().default(""),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [uniqueIndex("fin_fixed_assets_code_uq").on(t.code)],
);
export type FixedAsset = typeof fixedAssets.$inferSelect;

export const depreciationLines = sqliteTable(
  "fin_depreciation_lines",
  {
    id: id(),
    /** yyyy-mm */
    period: text("period").notNull(),
    assetId: text("asset_id").notNull(),
    journalId: text("journal_id").notNull(),
    amount: integer("amount").notNull(),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  },
  (t) => [uniqueIndex("fin_depr_asset_period_uq").on(t.assetId, t.period), index("fin_depr_period_idx").on(t.period)],
);

export const budgets = sqliteTable(
  "fin_budgets",
  {
    id: id(),
    accountId: text("account_id").notNull(),
    /** yyyy-mm */
    period: text("period").notNull(),
    /** Nilai menurut saldo normal akun (pendapatan & beban positif). */
    amount: integer("amount").notNull(),
    updatedBy: integer("updated_by"),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  },
  (t) => [uniqueIndex("fin_budgets_acc_period_uq").on(t.accountId, t.period), index("fin_budgets_period_idx").on(t.period)],
);

/* ---------------------------------------------------------------- Retur & giro */

export const returnKinds = ["penjualan", "pembelian"] as const;
export type ReturnKind = (typeof returnKinds)[number];
/** potong_tagihan = mengurangi sisa faktur; uang_muka = jadi saldo uang muka kontak; tunai = dikembalikan lewat kas/bank. */
export const returnSettlements = ["potong_tagihan", "uang_muka", "tunai"] as const;
export type ReturnSettlement = (typeof returnSettlements)[number];

export const returns = sqliteTable(
  "fin_returns",
  {
    id: id(),
    kind: text("kind").$type<ReturnKind>().notNull(),
    number: text("number").notNull(),
    date: text("date").notNull(),
    contactId: text("contact_id").notNull(),
    invoiceId: text("invoice_id"),
    billId: text("bill_id"),
    settlement: text("settlement").$type<ReturnSettlement>().notNull(),
    cashAccountId: text("cash_account_id"),
    subtotal: integer("subtotal").notNull().default(0),
    tax: integer("tax").notNull().default(0),
    total: integer("total").notNull().default(0),
    /** Retur penjualan: nilai pokok barang yang kembali ke gudang (Dr persediaan, Cr HPP). */
    costBack: integer("cost_back").notNull().default(0),
    memo: text("memo").notNull().default(""),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [uniqueIndex("fin_returns_number_uq").on(t.number), index("fin_returns_invoice_idx").on(t.invoiceId), index("fin_returns_bill_idx").on(t.billId), index("fin_returns_contact_idx").on(t.contactId)],
);
export type Return = typeof returns.$inferSelect;

export const returnLines = sqliteTable(
  "fin_return_lines",
  {
    id: id(),
    returnId: text("return_id").notNull(),
    description: text("description").notNull().default(""),
    qty: real("qty").notNull().default(1),
    unit: text("unit").notNull().default(""),
    price: integer("price").notNull().default(0),
    amount: integer("amount").notNull().default(0),
    /** Retur pembelian: rekening yang dikredit (persediaan/beban). */
    accountId: text("account_id"),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [index("fin_return_lines_ret_idx").on(t.returnId)],
);

export const giroKinds = ["masuk", "keluar"] as const;
export type GiroKind = (typeof giroKinds)[number];
export const giroStatuses = ["beredar", "cair", "tolak"] as const;
export type GiroStatus = (typeof giroStatuses)[number];

export const giros = sqliteTable(
  "fin_giros",
  {
    id: id(),
    kind: text("kind").$type<GiroKind>().notNull(),
    giroNo: text("giro_no").notNull(),
    bank: text("bank").notNull().default(""),
    contactId: text("contact_id").notNull(),
    amount: integer("amount").notNull(),
    issueDate: text("issue_date").notNull(),
    dueDate: text("due_date").notNull(),
    status: text("status").$type<GiroStatus>().notNull().default("beredar"),
    /** Penerimaan (giro masuk) / pembayaran (giro keluar) yang dibuat saat giro dicatat. */
    docId: text("doc_id"),
    clearedDate: text("cleared_date"),
    clearedAccountId: text("cleared_account_id"),
    note: text("note").notNull().default(""),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [index("fin_giros_kind_status_idx").on(t.kind, t.status, t.dueDate)],
);
export type Giro = typeof giros.$inferSelect;

/* ---------------------------------------------------------------- Data induk Zahir & pembelian */

const masterCols = {
  code: text("code").notNull(),
  name: text("name").notNull(),
  note: text("note").notNull().default(""),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
};

export const units = sqliteTable("fin_units", { id: id(), ...masterCols, ...created }, (t) => [uniqueIndex("fin_units_code_uq").on(t.code)]);
export const departments = sqliteTable("fin_departments", { id: id(), ...masterCols, ...created }, (t) => [uniqueIndex("fin_departments_code_uq").on(t.code)]);
export const taxes = sqliteTable(
  "fin_taxes",
  { id: id(), ...masterCols, rate: real("rate").notNull().default(0), salesAccountId: text("sales_account_id"), purchaseAccountId: text("purchase_account_id"), ...created },
  (t) => [uniqueIndex("fin_taxes_code_uq").on(t.code)],
);
export const projectStatuses = ["aktif", "selesai", "batal"] as const;
export const projects = sqliteTable(
  "fin_projects",
  {
    id: id(),
    ...masterCols,
    contactId: text("contact_id"),
    location: text("location").notNull().default(""),
    startDate: text("start_date"),
    endDate: text("end_date"),
    budget: integer("budget").notNull().default(0),
    status: text("status").$type<(typeof projectStatuses)[number]>().notNull().default("aktif"),
    ...created,
  },
  (t) => [uniqueIndex("fin_projects_code_uq").on(t.code)],
);

export const purchaseOrderKinds = ["rfq", "po"] as const;
export type PurchaseOrderKind = (typeof purchaseOrderKinds)[number];
export const purchaseOrderStatuses = ["draft", "dikirim", "diterima", "selesai", "batal"] as const;
export const purchaseOrders = sqliteTable(
  "fin_purchase_orders",
  {
    id: id(),
    kind: text("kind").$type<PurchaseOrderKind>().notNull(),
    number: text("number").notNull(),
    date: text("date").notNull(),
    contactId: text("contact_id").notNull(),
    expectedDate: text("expected_date"),
    status: text("status").$type<(typeof purchaseOrderStatuses)[number]>().notNull().default("draft"),
    subtotal: integer("subtotal").notNull().default(0),
    tax: integer("tax").notNull().default(0),
    total: integer("total").notNull().default(0),
    memo: text("memo").notNull().default(""),
    /** PO yang dibuat dari permintaan penawaran (id RFQ). */
    sourceId: text("source_id"),
    /** Faktur pembelian hasil PO ini. */
    billId: text("bill_id"),
    createdBy: createdBy(),
    ...created,
  },
  (t) => [uniqueIndex("fin_purchase_orders_number_uq").on(t.number), index("fin_purchase_orders_contact_idx").on(t.contactId)],
);
export const purchaseOrderLines = sqliteTable(
  "fin_purchase_order_lines",
  {
    id: id(),
    orderId: text("order_id").notNull(),
    itemId: text("item_id"),
    description: text("description").notNull().default(""),
    qty: real("qty").notNull().default(1),
    unit: text("unit").notNull().default(""),
    price: integer("price").notNull().default(0),
    amount: integer("amount").notNull().default(0),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [index("fin_pol_order_idx").on(t.orderId)],
);

/** Batch impor saldo awal piutang/hutang per faktur dari Zahir (bisa dibatalkan per batch). */
export const openingBatches = sqliteTable("fin_opening_batches", {
  id: id(),
  kind: text("kind").$type<"piutang" | "hutang">().notNull(),
  asOf: text("as_of").notNull(),
  fileName: text("file_name").notNull().default(""),
  rowCount: integer("row_count").notNull().default(0),
  total: integer("total").notNull().default(0),
  glBalance: integer("gl_balance").notNull().default(0),
  difference: integer("difference").notNull().default(0),
  reason: text("reason").notNull().default(""),
  createdBy: createdBy(),
  createdByName: text("created_by_name").notNull().default(""),
  cancelledAt: integer("cancelled_at", { mode: "timestamp" }),
  cancelledByName: text("cancelled_by_name"),
  ...created,
});
