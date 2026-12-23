import { IDR, formatIDR, formatCompactIDR } from './currencyUtils';
import { animateNumber, animateBarWidth, highlightNewRow, pulseBadge } from './motion';

/**
 * Preset transaksi akuntansi berpasangan (Double-Entry Bookkeeping)
 * Setiap transaksi memengaruhi sisi Debit & Kredit secara seimbang sehingga
 * Persamaan Dasar Akuntansi (Aset = Liabilitas + Ekuitas) selalu terjaga.
 */
const TRANSACTION_TEMPLATES = [
  {
    id: 'modal',
    shortLabel: '+ Setoran Modal',
    desc: 'Setoran modal awal tunai pemilik',
    defaultAmount: 50_000_000,
    debit: { code: '1-101', name: 'Kas & Setara Kas', side: 'asset', sign: +1 },
    credit: { code: '3-101', name: 'Modal Ekuitas', side: 'equity', sign: +1 },
  },
  {
    id: 'peralatan_kredit',
    shortLabel: '+ Peralatan (Kredit)',
    desc: 'Pembelian laptop & perangkat kerja secara kredit',
    defaultAmount: 15_000_000,
    debit: { code: '1-201', name: 'Peralatan Kantor', side: 'asset', sign: +1 },
    credit: { code: '2-101', name: 'Utang Usaha', side: 'liability', sign: +1 },
  },
  {
    id: 'pendapatan_jasa',
    shortLabel: '+ Pendapatan Jasa',
    desc: 'Penerimaan pendapatan jasa konsultasi & audit',
    defaultAmount: 18_500_000,
    debit: { code: '1-101', name: 'Kas & Setara Kas', side: 'asset', sign: +1 },
    credit: { code: '4-101', name: 'Pendapatan Jasa (Ekuitas)', side: 'equity', sign: +1 },
  },
  {
    id: 'beban_ops',
    shortLabel: '− Beban Operasional',
    desc: 'Pembayaran beban sewa & utilitas bulanan',
    defaultAmount: 6_200_000,
    debit: { code: '5-101', name: 'Beban Operasional (-Ekuitas)', side: 'equity', sign: -1 },
    credit: { code: '1-101', name: 'Kas & Setara Kas', side: 'asset', sign: -1 },
  },
  {
    id: 'bayar_utang',
    shortLabel: '− Pelunasan Utang',
    desc: 'Pelunasan sebagian utang usaha pembelian peralatan',
    defaultAmount: 7_500_000,
    debit: { code: '2-101', name: 'Utang Usaha', side: 'liability', sign: -1 },
    credit: { code: '1-101', name: 'Kas & Setara Kas', side: 'asset', sign: -1 },
  },
];

const RATIO_PRESETS = [
  {
    id: 'sehat',
    label: 'Entitas Sehat',
    currentAssets: 180_000_000,
    currentLiab: 75_000_000,
    totalAssets: 320_000_000,
    totalDebt: 95_000_000,
    revenue: 250_000_000,
    netIncome: 47_500_000,
  },
  {
    id: 'ekspansi',
    label: 'Ekspansi Agresif',
    currentAssets: 140_000_000,
    currentLiab: 110_000_000,
    totalAssets: 420_000_000,
    totalDebt: 245_000_000,
    revenue: 340_000_000,
    netIncome: 34_000_000,
  },
  {
    id: 'ketat',
    label: 'Likuiditas Ketat',
    currentAssets: 65_000_000,
    currentLiab: 85_000_000,
    totalAssets: 210_000_000,
    totalDebt: 155_000_000,
    revenue: 160_000_000,
    netIncome: 8_000_000,
  },
];

function computeTotals(entries) {
  let assets = IDR(0);
  let liabilities = IDR(0);
  let equity = IDR(0);
  let totalDebit = IDR(0);
  let totalCredit = IDR(0);
  let cash = IDR(0);

  const applySide = (leg, amt) => {
    const delta = IDR(amt).multiply(leg.sign);
    if (leg.side === 'asset') assets = assets.add(delta);
    else if (leg.side === 'liability') liabilities = liabilities.add(delta);
    else if (leg.side === 'equity') equity = equity.add(delta);
    if (leg.code === '1-101') cash = cash.add(delta);
  };

  entries.forEach((e) => {
    const tpl = TRANSACTION_TEMPLATES.find((t) => t.id === e.tplId);
    if (!tpl) return;
    applySide(tpl.debit, e.amount);
    applySide(tpl.credit, e.amount);
    totalDebit = totalDebit.add(e.amount);
    totalCredit = totalCredit.add(e.amount);
  });

  const rightSide = liabilities.add(equity);
  const balanced = assets.intValue === rightSide.intValue && totalDebit.intValue === totalCredit.intValue;

  return {
    assets: assets.value,
    liabilities: liabilities.value,
    equity: equity.value,
    rightSide: rightSide.value,
    cash: cash.value,
    totalDebit: totalDebit.value,
    totalCredit: totalCredit.value,
    balanced,
  };
}

export function mountAccountingLab(root) {
  if (!root) return;

  let seq = 4;
  let activeTab = 'ledger';
  let entries = [
    { id: 1, tplId: 'modal', amount: 50_000_000 },
    { id: 2, tplId: 'peralatan_kredit', amount: 15_000_000 },
    { id: 3, tplId: 'pendapatan_jasa', amount: 18_500_000 },
  ];
  let ratioState = { ...RATIO_PRESETS[0] };
  let warningMsg = '';

  root.innerHTML = `
    <div class="card-featured p-4 sm:p-6">
      <!-- Header & Tab Switcher -->
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-linesubtle pb-4">
        <div>
          <div class="inline-flex items-center gap-1.5 rounded-full bg-mintbg border border-mint/25 px-3 py-0.5 font-mono text-[10.5px] font-bold uppercase tracking-[0.08em] text-mint mb-1.5" id="acc-balance-badge">
            <span>●</span> <span id="acc-balance-text">NERACA SEIMBANG · DOUBLE-ENTRY</span>
          </div>
          <h3 class="font-display text-2xl sm:text-[28px] font-semibold text-ink leading-tight">Simulasi Neraca &amp; Audit Rasio</h3>
          <p class="text-xs sm:text-sm text-ink2 mt-0.5">Uji langsung pencatatan Jurnal Umum berpasangan (Debit = Kredit) dan analisis rasio likuiditas/profitabilitas.</p>
        </div>

        <div class="grid grid-cols-2 gap-1 rounded-xl border border-line bg-deep p-1 sm:w-auto shrink-0" role="tablist" aria-label="Mode Simulasi Akuntansi">
          <button type="button" role="tab" aria-selected="true" data-acc-tab="ledger"
            class="acc-tab-btn rounded-lg px-3 py-2 text-xs sm:text-[13px] font-semibold transition-colors bg-plum text-white cursor-pointer">
            Jurnal &amp; Neraca
          </button>
          <button type="button" role="tab" aria-selected="false" data-acc-tab="ratios"
            class="acc-tab-btn rounded-lg px-3 py-2 text-xs sm:text-[13px] font-semibold transition-colors text-ink2 hover:text-ink cursor-pointer">
            Rasio Keuangan
          </button>
        </div>
      </div>

      <!-- PANEL 1: JURNAL UMUM & PERSAMAAN DASAR AKUNTANSI -->
      <div id="acc-panel-ledger" class="pt-4 space-y-4">
        <!-- Persamaan Dasar Akuntansi: Aset = Liabilitas + Ekuitas -->
        <div class="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-2.5 md:gap-3 items-center">
          <div class="rounded-xl border border-line bg-deep p-3.5">
            <div class="flex items-center justify-between text-[11px] font-mono font-bold uppercase tracking-wider text-muted">
              <span>TOTAL ASET (AKTIVA)</span>
              <span id="acc-cash-pill" class="text-orchid">Kas: Rp 0</span>
            </div>
            <div id="acc-val-assets" class="font-mono text-xl sm:text-2xl font-bold text-ink mt-1 tabular-nums">Rp 0</div>
            <div class="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface border border-linesubtle">
              <div id="acc-bar-assets" class="h-full rounded-full bg-plum" style="width: 100%"></div>
            </div>
          </div>

          <div class="hidden md:flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface font-mono text-base font-bold text-orchid">=</div>

          <div class="rounded-xl border border-line bg-deep p-3.5">
            <div class="flex items-center justify-between text-[11px] font-mono font-bold uppercase tracking-wider text-muted">
              <span>LIABILITAS + EKUITAS (PASIVA)</span>
              <span id="acc-pasiva-split" class="text-ink2">L: 0 · E: 0</span>
            </div>
            <div id="acc-val-pasiva" class="font-mono text-xl sm:text-2xl font-bold text-orchid mt-1 tabular-nums">Rp 0</div>
            <div class="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-surface border border-linesubtle">
              <div id="acc-bar-liab" class="h-full bg-crimson" style="width: 20%" title="Porsi Liabilitas"></div>
              <div id="acc-bar-eq" class="h-full bg-orchid" style="width: 80%" title="Porsi Ekuitas"></div>
            </div>
          </div>
        </div>

        <!-- Tombol Transaksi Cepat 1-Klik + Input Kustom -->
        <div class="rounded-xl border border-linesubtle bg-raised/60 p-3 sm:p-3.5 space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-mono text-[11px] font-bold uppercase tracking-wider text-muted">Posting Transaksi Cepat:</span>
            <button type="button" id="acc-reset-ledger" class="font-mono text-[11px] font-bold text-orchid hover:underline cursor-pointer">↺ Reset Buku Besar</button>
          </div>
          <div class="flex flex-wrap gap-1.5" id="acc-quick-btns">
            ${TRANSACTION_TEMPLATES.map(
              (t) => `<button type="button" data-quick-tpl="${t.id}"
                class="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-orchid hover:bg-deep cursor-pointer">
                ${t.shortLabel} <span class="font-mono text-[11px] text-muted">(${formatCompactIDR(t.defaultAmount)})</span>
              </button>`
            ).join('')}
          </div>

          <!-- Form Transaksi Kustom Ringkas -->
          <form id="acc-custom-form" class="grid grid-cols-1 sm:grid-cols-[1.3fr_1fr_auto] gap-2 pt-1">
            <select id="acc-tpl-select" aria-label="Pilih jenis transaksi"
              class="rounded-lg border border-line bg-surface px-3 py-2 text-xs sm:text-[13px] font-medium text-ink focus:border-orchid focus:outline-none">
              ${TRANSACTION_TEMPLATES.map((t) => `<option value="${t.id}">${t.desc}</option>`).join('')}
            </select>
            <input id="acc-amount-input" type="number" min="100000" step="100000" value="10000000" aria-label="Nominal transaksi dalam Rupiah"
              placeholder="Nominal (Rp)"
              class="rounded-lg border border-line bg-surface px-3 py-2 font-mono text-xs sm:text-[13px] text-ink focus:border-orchid focus:outline-none" />
            <button type="submit"
              class="rounded-lg bg-plum px-4 py-2 text-xs sm:text-[13px] font-semibold text-white transition-colors hover:bg-plumhover cursor-pointer">
              + Posting Jurnal
            </button>
          </form>
          <p id="acc-warning" class="hidden rounded-lg bg-warnbg px-3 py-1.5 text-xs font-medium text-warn" role="alert"></p>
        </div>

        <!-- Tabel Jurnal Umum Berpasangan -->
        <div class="overflow-x-auto rounded-xl border border-line bg-surface">
          <table class="w-full text-left border-collapse text-xs sm:text-[13px]">
            <thead>
              <tr class="border-b border-line bg-deep font-mono text-[11px] uppercase text-muted">
                <th class="py-2.5 px-3">Kode &amp; Nama Akun</th>
                <th class="py-2.5 px-3 text-right">Debit (Rp)</th>
                <th class="py-2.5 px-3 text-right">Kredit (Rp)</th>
                <th class="py-2.5 px-2 text-center w-9" aria-label="Aksi"></th>
              </tr>
            </thead>
            <tbody id="acc-journal-body" class="divide-y divide-linesubtle"></tbody>
            <tfoot>
              <tr class="border-t-2 border-line bg-deep font-mono text-xs font-bold text-ink">
                <td class="py-2.5 px-3">TOTAL JURNAL UMUM</td>
                <td id="acc-total-debit" class="py-2.5 px-3 text-right text-ink tabular-nums">Rp 0</td>
                <td id="acc-total-credit" class="py-2.5 px-3 text-right text-orchid tabular-nums">Rp 0</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <!-- PANEL 2: KALKULATOR RASIO KEUANGAN & AUDIT CEPAT -->
      <div id="acc-panel-ratios" class="hidden pt-4 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="font-mono text-[11px] font-bold uppercase tracking-wider text-muted">Preset Skenario Audit:</span>
          <div class="flex flex-wrap gap-1.5">
            <button type="button" id="acc-sync-from-ledger"
              class="rounded-lg border border-orchid/40 bg-surface px-2.5 py-1 font-mono text-[11px] font-bold text-orchid transition-colors hover:bg-raised cursor-pointer"
              title="Hitung rasio langsung dari posisi Jurnal & Neraca saat ini">⇄ Dari Jurnal</button>
            ${RATIO_PRESETS.map(
              (p, i) => `<button type="button" data-ratio-preset="${p.id}"
                class="ratio-preset-btn rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  i === 0 ? 'border-plum bg-plum text-white' : 'border-line bg-deep text-ink2 hover:text-ink'
                }">${p.label}</button>`
            ).join('')}
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <!-- Input Slider Komponen Laporan Keuangan -->
          <div class="space-y-3 rounded-xl border border-line bg-deep p-3.5">
            <div>
              <div class="flex justify-between text-xs font-medium">
                <label for="r-ca" class="text-ink2">Aset Lancar</label>
                <span id="lbl-ca" class="font-mono font-bold text-ink"></span>
              </div>
              <input id="r-ca" data-ratio-field="currentAssets" type="range" min="20000000" max="400000000" step="5000000" value="${ratioState.currentAssets}" class="mt-1 w-full accent-plum cursor-pointer" />
            </div>
            <div>
              <div class="flex justify-between text-xs font-medium">
                <label for="r-cl" class="text-ink2">Liabilitas Jangka Pendek</label>
                <span id="lbl-cl" class="font-mono font-bold text-ink"></span>
              </div>
              <input id="r-cl" data-ratio-field="currentLiab" type="range" min="20000000" max="300000000" step="5000000" value="${ratioState.currentLiab}" class="mt-1 w-full accent-plum cursor-pointer" />
            </div>
            <div>
              <div class="flex justify-between text-xs font-medium">
                <label for="r-rev" class="text-ink2">Pendapatan Usaha</label>
                <span id="lbl-rev" class="font-mono font-bold text-ink"></span>
              </div>
              <input id="r-rev" data-ratio-field="revenue" type="range" min="50000000" max="500000000" step="10000000" value="${ratioState.revenue}" class="mt-1 w-full accent-plum cursor-pointer" />
            </div>
            <div>
              <div class="flex justify-between text-xs font-medium">
                <label for="r-ni" class="text-ink2">Laba Bersih</label>
                <span id="lbl-ni" class="font-mono font-bold text-ink"></span>
              </div>
              <input id="r-ni" data-ratio-field="netIncome" type="range" min="0" max="150000000" step="2500000" value="${ratioState.netIncome}" class="mt-1 w-full accent-plum cursor-pointer" />
            </div>
          </div>

          <!-- Output Kartu Rasio Audit + Indikator Kesehatan -->
          <div class="grid grid-cols-1 gap-2.5">
            <div class="rounded-xl border border-line bg-surface p-3.5 flex flex-col justify-between">
              <div class="flex items-center justify-between gap-2">
                <span class="font-mono text-[11px] font-bold uppercase text-muted">1. Current Ratio (Likuiditas)</span>
                <span id="ratio-cr-badge" class="rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-bold"></span>
              </div>
              <div class="mt-1 flex items-baseline justify-between">
                <span id="ratio-cr-val" class="font-mono text-2xl font-bold text-ink tabular-nums">0,00x</span>
                <span class="text-[11.5px] text-muted">Target sehat ≥ 1,50x</span>
              </div>
              <div class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-deep">
                <div id="ratio-cr-bar" class="h-full rounded-full bg-plum" style="width: 50%"></div>
              </div>
            </div>

            <div class="rounded-xl border border-line bg-surface p-3.5 flex flex-col justify-between">
              <div class="flex items-center justify-between gap-2">
                <span class="font-mono text-[11px] font-bold uppercase text-muted">2. Net Profit Margin (Profitabilitas)</span>
                <span id="ratio-npm-badge" class="rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-bold"></span>
              </div>
              <div class="mt-1 flex items-baseline justify-between">
                <span id="ratio-npm-val" class="font-mono text-2xl font-bold text-ink tabular-nums">0,0%</span>
                <span class="text-[11.5px] text-muted">Laba Bersih / Pendapatan</span>
              </div>
              <div class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-deep">
                <div id="ratio-npm-bar" class="h-full rounded-full bg-orchid" style="width: 40%"></div>
              </div>
            </div>

            <div class="rounded-xl border border-line bg-deep/70 p-3 text-xs text-ink2 leading-relaxed" id="ratio-audit-note"></div>
          </div>
        </div>
      </div>
    </div>
  `;

  const elAssets = root.querySelector('#acc-val-assets');
  const elPasiva = root.querySelector('#acc-val-pasiva');
  const elCashPill = root.querySelector('#acc-cash-pill');
  const elPasivaSplit = root.querySelector('#acc-pasiva-split');
  const barAssets = root.querySelector('#acc-bar-assets');
  const barLiab = root.querySelector('#acc-bar-liab');
  const barEq = root.querySelector('#acc-bar-eq');
  const tbody = root.querySelector('#acc-journal-body');
  const elTotDebit = root.querySelector('#acc-total-debit');
  const elTotCredit = root.querySelector('#acc-total-credit');
  const elWarn = root.querySelector('#acc-warning');
  const elBadge = root.querySelector('#acc-balance-badge');
  const elBadgeText = root.querySelector('#acc-balance-text');

  function showWarning(msg) {
    warningMsg = msg;
    if (!msg) {
      elWarn.classList.add('hidden');
      elWarn.textContent = '';
    } else {
      elWarn.textContent = msg;
      elWarn.classList.remove('hidden');
    }
  }

  function renderLedger(lastAddedId = null) {
    const t = computeTotals(entries);

    animateNumber(elAssets, t.assets, { isRupiah: true });
    animateNumber(elPasiva, t.rightSide, { isRupiah: true });
    animateNumber(elTotDebit, t.totalDebit, { isRupiah: true });
    animateNumber(elTotCredit, t.totalCredit, { isRupiah: true });

    elCashPill.textContent = `Kas: ${formatCompactIDR(t.cash)}`;
    elPasivaSplit.textContent = `Utang: ${formatCompactIDR(t.liabilities)} · Ekuitas: ${formatCompactIDR(t.equity)}`;

    const denom = Math.max(1, Math.abs(t.liabilities) + Math.abs(t.equity));
    const liabPct = Math.max(0, Math.round((Math.max(0, t.liabilities) / denom) * 100));
    const eqPct = 100 - liabPct;
    animateBarWidth(barAssets, entries.length ? 100 : 0);
    animateBarWidth(barLiab, entries.length ? liabPct : 0);
    animateBarWidth(barEq, entries.length ? eqPct : 0);

    elBadgeText.textContent = t.balanced
      ? `NERACA SEIMBANG · ${entries.length} JURNAL`
      : 'PERIKSA SELISIH NERACA';
    pulseBadge(elBadge);

    if (!entries.length) {
      tbody.innerHTML = `<tr><td colspan="4" class="py-6 text-center text-xs text-muted">Buku besar kosong. Klik salah satu tombol transaksi di atas untuk mencatat jurnal pertama.</td></tr>`;
      return;
    }

    tbody.innerHTML = entries
      .map((entry) => {
        const tpl = TRANSACTION_TEMPLATES.find((x) => x.id === entry.tplId);
        if (!tpl) return '';
        const amt = formatIDR(entry.amount).replace(/^Rp\s*/, '');
        return `
          <tr data-entry-row="${entry.id}" class="hover:bg-raised/60 transition-colors">
            <td class="py-2 px-3">
              <div class="font-medium text-ink"><span class="font-mono text-[11px] text-orchid mr-1.5">${tpl.debit.code}</span>${tpl.debit.name}</div>
              <div class="pl-5 text-ink2 mt-0.5"><span class="font-mono text-[11px] text-muted mr-1.5">${tpl.credit.code}</span>${tpl.credit.name}</div>
              <div class="text-[11px] text-muted italic mt-0.5">${tpl.desc}</div>
            </td>
            <td class="py-2 px-3 text-right font-mono align-top font-semibold text-ink tabular-nums">
              <div>${amt}</div>
              <div class="text-muted font-normal mt-0.5">—</div>
            </td>
            <td class="py-2 px-3 text-right font-mono align-top font-semibold text-ink tabular-nums">
              <div class="text-muted font-normal">—</div>
              <div class="mt-0.5">${amt}</div>
            </td>
            <td class="py-2 px-2 text-center align-middle">
              <button type="button" data-del-entry="${entry.id}" aria-label="Hapus jurnal" title="Hapus jurnal ini"
                class="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-deep hover:text-crimson cursor-pointer">✕</button>
            </td>
          </tr>
        `;
      })
      .join('');

    if (lastAddedId !== null) {
      highlightNewRow(tbody.querySelector(`[data-entry-row="${lastAddedId}"]`));
    }
  }

  function tryAddEntry(tplId, rawAmount) {
    const amount = IDR(rawAmount).value;
    if (!Number.isFinite(amount) || amount < 100_000) {
      showWarning('Masukkan nominal transaksi minimal Rp 100.000.');
      return;
    }
    const candidate = [...entries, { id: ++seq, tplId, amount }];
    const nextTotals = computeTotals(candidate);
    if (nextTotals.cash < 0) {
      showWarning(`Saldo Kas tidak mencukupi (${formatIDR(computeTotals(entries).cash)}) untuk pengeluaran ini. Tambahkan Setoran Modal atau Pendapatan dulu.`);
      return;
    }
    if (nextTotals.liabilities < 0) {
      showWarning(`Pelunasan melebihi sisa Utang Usaha (${formatIDR(computeTotals(entries).liabilities)}).`);
      return;
    }
    showWarning('');
    entries = candidate;
    renderLedger(seq);
  }

  function renderRatios() {
    const ca = IDR(ratioState.currentAssets).value;
    const cl = Math.max(1, IDR(ratioState.currentLiab).value);
    const rev = Math.max(1, IDR(ratioState.revenue).value);
    const ni = IDR(ratioState.netIncome).value;

    root.querySelector('#lbl-ca').textContent = formatCompactIDR(ca);
    root.querySelector('#lbl-cl').textContent = formatCompactIDR(cl);
    root.querySelector('#lbl-rev').textContent = formatCompactIDR(rev);
    root.querySelector('#lbl-ni').textContent = formatCompactIDR(ni);

    const cr = ca / cl;
    const npm = (ni / rev) * 100;

    animateNumber(root.querySelector('#ratio-cr-val'), cr, { decimals: 2, suffix: 'x', duration: 0.45 });
    animateNumber(root.querySelector('#ratio-npm-val'), npm, { decimals: 1, suffix: '%', duration: 0.45 });

    animateBarWidth(root.querySelector('#ratio-cr-bar'), Math.min(100, (cr / 3) * 100));
    animateBarWidth(root.querySelector('#ratio-npm-bar'), Math.min(100, Math.max(0, (npm / 35) * 100)));

    const crBadge = root.querySelector('#ratio-cr-badge');
    if (cr >= 1.5) {
      crBadge.textContent = 'LIKUID & SEHAT';
      crBadge.className = 'rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-bold bg-mintbg text-mint';
    } else if (cr >= 1.0) {
      crBadge.textContent = 'WASPADA';
      crBadge.className = 'rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-bold bg-warnbg text-warn';
    } else {
      crBadge.textContent = 'DEFISIT LIKUIDITAS';
      crBadge.className = 'rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-bold bg-crimson/15 text-crimson';
    }

    const npmBadge = root.querySelector('#ratio-npm-badge');
    if (npm >= 15) {
      npmBadge.textContent = 'MARGIN KUAT';
      npmBadge.className = 'rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-bold bg-mintbg text-mint';
    } else if (npm >= 7) {
      npmBadge.textContent = 'MODERAT';
      npmBadge.className = 'rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-bold bg-warnbg text-warn';
    } else {
      npmBadge.textContent = 'MARGIN TIPIS';
      npmBadge.className = 'rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-bold bg-crimson/15 text-crimson';
    }

    const noteEl = root.querySelector('#ratio-audit-note');
    const crText = cr >= 1.5
      ? `Aset lancar menutup <b>${cr.toFixed(2).replace('.', ',')}×</b> kewajiban jangka pendek (aman).`
      : cr >= 1.0
        ? `Rasio lancar <b>${cr.toFixed(2).replace('.', ',')}×</b> masih menutup utang lancar namun cadangan kas tipis.`
        : `Perhatian audit: Aset lancar (<b>${cr.toFixed(2).replace('.', ',')}×</b>) di bawah liabilitas jangka pendek.`;
    noteEl.innerHTML = `<b class="text-ink">Catatan Audit Cepat:</b> ${crText} Margin laba bersih berada di level <b>${npm.toFixed(1).replace('.', ',')}%</b> dari pendapatan.`;
  }

  // Event Delegation
  root.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('[data-acc-tab]');
    if (tabBtn) {
      activeTab = tabBtn.dataset.accTab;
      root.querySelectorAll('[data-acc-tab]').forEach((b) => {
        const isAct = b.dataset.accTab === activeTab;
        b.setAttribute('aria-selected', isAct ? 'true' : 'false');
        b.className = `acc-tab-btn rounded-lg px-3 py-2 text-xs sm:text-[13px] font-semibold transition-colors cursor-pointer ${
          isAct ? 'bg-plum text-white' : 'text-ink2 hover:text-ink'
        }`;
      });
      root.querySelector('#acc-panel-ledger').classList.toggle('hidden', activeTab !== 'ledger');
      root.querySelector('#acc-panel-ratios').classList.toggle('hidden', activeTab !== 'ratios');
      if (activeTab === 'ratios') renderRatios();
      return;
    }

    const quickBtn = e.target.closest('[data-quick-tpl]');
    if (quickBtn) {
      const tpl = TRANSACTION_TEMPLATES.find((t) => t.id === quickBtn.dataset.quickTpl);
      if (tpl) tryAddEntry(tpl.id, tpl.defaultAmount);
      return;
    }

    const delBtn = e.target.closest('[data-del-entry]');
    if (delBtn) {
      const id = Number(delBtn.dataset.delEntry);
      entries = entries.filter((x) => x.id !== id);
      showWarning('');
      renderLedger();
      return;
    }

    if (e.target.closest('#acc-reset-ledger')) {
      entries = [
        { id: ++seq, tplId: 'modal', amount: 50_000_000 },
        { id: ++seq, tplId: 'peralatan_kredit', amount: 15_000_000 },
        { id: ++seq, tplId: 'pendapatan_jasa', amount: 18_500_000 },
      ];
      showWarning('');
      renderLedger();
      return;
    }

    if (e.target.closest('#acc-sync-from-ledger')) {
      const t = computeTotals(entries);
      let rev = IDR(0);
      let exp = IDR(0);
      entries.forEach((en) => {
        if (en.tplId === 'pendapatan_jasa') rev = rev.add(en.amount);
        if (en.tplId === 'beban_ops') exp = exp.add(en.amount);
      });
      const syncedRev = Math.max(50_000_000, rev.value || 50_000_000);
      const syncedNi = Math.max(0, rev.subtract(exp).value);
      ratioState = {
        ...ratioState,
        currentAssets: Math.max(20_000_000, Math.min(400_000_000, t.assets || 20_000_000)),
        currentLiab: Math.max(20_000_000, Math.min(300_000_000, t.liabilities || 20_000_000)),
        revenue: Math.min(500_000_000, syncedRev),
        netIncome: Math.min(150_000_000, syncedNi),
      };
      root.querySelectorAll('[data-ratio-field]').forEach((inp) => {
        const f = inp.dataset.ratioField;
        if (f in ratioState) inp.value = String(ratioState[f]);
      });
      root.querySelectorAll('[data-ratio-preset]').forEach((b) => {
        b.className = 'ratio-preset-btn rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer border-line bg-deep text-ink2 hover:text-ink';
      });
      renderRatios();
      return;
    }

    const presetBtn = e.target.closest('[data-ratio-preset]');
    if (presetBtn) {
      const preset = RATIO_PRESETS.find((p) => p.id === presetBtn.dataset.ratioPreset);
      if (!preset) return;
      ratioState = { ...preset };
      root.querySelectorAll('[data-ratio-field]').forEach((inp) => {
        const f = inp.dataset.ratioField;
        if (f in ratioState) inp.value = String(ratioState[f]);
      });
      root.querySelectorAll('[data-ratio-preset]').forEach((b) => {
        const act = b.dataset.ratioPreset === preset.id;
        b.className = `ratio-preset-btn rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
          act ? 'border-plum bg-plum text-white' : 'border-line bg-deep text-ink2 hover:text-ink'
        }`;
      });
      renderRatios();
    }
  });

  root.querySelector('#acc-custom-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const tplId = root.querySelector('#acc-tpl-select').value;
    const amt = Number(root.querySelector('#acc-amount-input').value);
    tryAddEntry(tplId, amt);
  });

  root.querySelector('#acc-tpl-select')?.addEventListener('change', (e) => {
    const tpl = TRANSACTION_TEMPLATES.find((t) => t.id === e.target.value);
    if (tpl) root.querySelector('#acc-amount-input').value = String(tpl.defaultAmount);
  });

  root.querySelectorAll('[data-ratio-field]').forEach((inp) => {
    inp.addEventListener('input', (e) => {
      const field = e.target.dataset.ratioField;
      ratioState[field] = Number(e.target.value);
      renderRatios();
    });
  });

  renderLedger();
}
