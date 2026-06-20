// ─────────────────────────────────────────────────────────────────────────────
// Financial Report Generator — pure JS, no React, no imports
// Returns a complete, self-contained HTML string for print-to-PDF export.
// ─────────────────────────────────────────────────────────────────────────────

// ── HTML escape ──────────────────────────────────────────────────────────────
// Every user-controlled string (instrument names, stock symbols, goal labels)
// MUST go through this before being interpolated into the report HTML.
// The report is rendered via document.write into a popup, so unescaped names
// could execute arbitrary script (self-XSS) if a user pastes a hostile name.
function esc(v) {
  if (v == null) return "—";
  return String(v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ── Formatters ───────────────────────────────────────────────────────────────
function fmt(n) {
  if (n == null || isNaN(n)) return "—";
  const abs = Math.abs(n);
  if (abs >= 1e7) return (n < 0 ? "-" : "") + "₹" + (abs / 1e7).toFixed(2) + " Cr";
  if (abs >= 1e5) return (n < 0 ? "-" : "") + "₹" + (abs / 1e5).toFixed(2) + " L";
  return (n < 0 ? "-₹" : "₹") + Math.abs(Math.round(n)).toLocaleString("en-IN");
}

function pct(n) {
  if (n == null || isNaN(n)) return "—";
  return n.toFixed(1) + "%";
}

function fmtDate(dateStr) {
  if (!dateStr) return "—";
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const parts = String(dateStr).split("-");
  if (parts.length === 2) {
    const y = parts[0], m = parseInt(parts[1], 10);
    return `${months[m - 1] || "?"} ${y}`;
  }
  return dateStr;
}

function fmtFullDate(d) {
  if (!d) return "—";
  const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

// ── Net worth computation ─────────────────────────────────────────────────────
function computeNetWorth(data) {
  const { sipCurrentValues = [], holdings = {}, stockPriceMap = {}, loanItems = [], loanResults = [], bankBalance = 0 } = data;

  const sipTotal = sipCurrentValues.reduce((s, v) => s + (v || 0), 0);

  const stocksTotal = (holdings.stocks || []).reduce((s, st) => {
    const price = stockPriceMap[st.symbol]?.priceINR;
    return s + (price != null ? price * (st.units || 0) : (st.avgCost || 0) * (st.units || 0));
  }, 0);

  const holdingsTotal = (holdings.items || []).reduce((s, it) => s + (it.amount || 0), 0);

  const loanBalance = loanItems.reduce((s, item, i) => {
    const res = loanResults[i];
    if (!res?.rows?.length) return s + (item.loanAmount || 0);
    const today = new Date();
    const [sm, sy] = (item.startDate || "0-2025").split("-").map(Number);
    const elapsed = Math.max(0, Math.min(
      (today.getFullYear() - sy) * 12 + (today.getMonth() - sm + 1),
      res.rows.length
    ));
    if (elapsed <= 0) return s + (item.loanAmount || 0);
    if (elapsed >= res.rows.length) return s;
    return s + (res.rows[Math.min(elapsed - 1, res.rows.length - 1)].remaining || 0);
  }, 0);

  return { sipTotal, stocksTotal, holdingsTotal, loanBalance, bankBalance, netWorth: sipTotal + stocksTotal + holdingsTotal - loanBalance + bankBalance };
}

// ── Holding category labels ───────────────────────────────────────────────────
const CAT_LABELS = {
  stocks: "Stocks / Direct Equity", property: "Real Estate / Property",
  emergency: "Emergency Fund", fd: "Fixed Deposit / Bonds",
  savings: "Savings / Cash", crypto: "Crypto / Alternative", other: "Other Asset",
};

// ── Mode labels ───────────────────────────────────────────────────────────────
const MODE_LABELS = { sip: "Mutual Fund SIP", fd: "Fixed Deposit", rd: "Recurring Deposit" };

// ── Inline SVG print icon ─────────────────────────────────────────────────────
const PRINT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>`;

// ── Report color palette (standalone HTML — cannot use CSS vars) ──────────────
const REPORT_COLORS = {
  textDark:       "#0f172a",
  textBody:       "#1e293b",
  textSecondary:  "#475569",
  textMuted:      "#64748b",
  textFaint:      "#94a3b8",
  bg:             "#ffffff",
  bgSubtle:       "#f8fafc",
  bgHeader:       "#f1f5f9",
  border:         "#e2e8f0",
  accent:         "#6366f1",
  accentHover:    "#4f46e5",
  green:          "#10b981",
  red:            "#ef4444",
  badgeGreenBg:   "#d1fae5",
  badgeGreenText: "#065f46",
  badgeRedBg:     "#fee2e2",
  badgeRedText:   "#991b1b",
  white:          "#ffffff",
};
const RC = REPORT_COLORS;

// ── Shared CSS ────────────────────────────────────────────────────────────────
function getStyles() {
  return `
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
      font-size: 13px;
      color: ${RC.textBody};
      background: ${RC.bg};
      line-height: 1.5;
      padding: 32px 40px 48px;
      max-width: 960px;
      margin: 0 auto;
    }
    h1 { font-size: 26px; font-weight: 900; color: ${RC.textDark}; letter-spacing: -0.5px; }
    h2 {
      font-size: 11px; font-weight: 800; text-transform: uppercase;
      letter-spacing: 0.07em; color: ${RC.accent};
      border-bottom: 2px solid ${RC.accent}; padding-bottom: 6px; margin-bottom: 16px;
    }
    .subtitle { color: ${RC.textMuted}; font-size: 13px; margin-top: 4px; }
    .date-line { color: ${RC.textFaint}; font-size: 12px; margin-top: 8px; }
    .section { margin-bottom: 36px; }
    .page-break { page-break-before: always; padding-top: 32px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th {
      background: ${RC.bgHeader}; color: ${RC.textSecondary}; font-weight: 700;
      text-align: left; padding: 8px 10px; border-bottom: 1.5px solid ${RC.border};
      font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em;
    }
    td { padding: 8px 10px; border-bottom: 1px solid ${RC.bgHeader}; vertical-align: middle; }
    tr:last-child td { border-bottom: none; }
    tr:nth-child(even) td { background: ${RC.bgSubtle}; }
    .tbl-wrap { border: 1px solid ${RC.border}; border-radius: 10px; overflow: hidden; margin-top: 10px; }
    .tbl-footer td { background: ${RC.bgHeader} !important; font-weight: 700; color: ${RC.textDark}; border-top: 1.5px solid ${RC.border}; }
    .green { color: ${RC.green}; font-weight: 700; }
    .red { color: ${RC.red}; font-weight: 700; }
    .muted { color: ${RC.textFaint}; }
    .bold { font-weight: 700; }
    .stat-grid {
      display: grid;
      gap: 16px;
      margin: 24px 0;
    }
    .stat-grid-2 { grid-template-columns: 1fr 1fr; }
    .stat-box {
      border: 1px solid ${RC.border}; border-radius: 12px;
      padding: 18px 20px; background: ${RC.bgSubtle};
    }
    .stat-label { font-size: 11px; font-weight: 600; color: ${RC.textMuted}; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 6px; }
    .stat-value { font-size: 26px; font-weight: 900; color: ${RC.textDark}; letter-spacing: -0.5px; }
    .stat-sub { font-size: 11px; color: ${RC.textFaint}; margin-top: 4px; }
    .bar-track { height: 8px; background: ${RC.border}; border-radius: 99px; overflow: hidden; margin-top: 6px; }
    .bar-fill { height: 100%; border-radius: 99px; background: ${RC.accent}; }
    .bar-fill-green { background: ${RC.green}; }
    .bar-fill-red { background: ${RC.red}; }
    .net-worth-bar-wrap { display: flex; gap: 0; border-radius: 10px; overflow: hidden; height: 28px; margin: 14px 0; }
    .net-worth-bar-assets { background: ${RC.accent}; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; color: ${RC.white}; }
    .net-worth-bar-liabilities { background: ${RC.red}; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; color: ${RC.white}; }
    .nw-legend { display: flex; gap: 20px; margin-top: 10px; font-size: 12px; }
    .nw-dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; margin-right: 5px; vertical-align: middle; }
    .regime-badge { display: inline-block; padding: 2px 8px; border-radius: 99px; font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; }
    .badge-green { background: ${RC.badgeGreenBg}; color: ${RC.badgeGreenText}; }
    .badge-red { background: ${RC.badgeRedBg}; color: ${RC.badgeRedText}; }
    .goal-bar-track { height: 6px; background: ${RC.border}; border-radius: 99px; overflow: hidden; min-width: 80px; display: inline-block; vertical-align: middle; margin-right: 6px; }
    .goal-bar-fill { height: 100%; background: ${RC.accent}; border-radius: 99px; }
    .print-btn {
      position: fixed; top: 16px; right: 16px;
      background: ${RC.accent}; color: ${RC.white}; border: none;
      border-radius: 8px; padding: 9px 18px; font-size: 13px; font-weight: 700;
      cursor: pointer; display: flex; align-items: center; gap: 6px;
      box-shadow: 0 2px 8px rgba(99,102,241,0.3);
    }
    .print-btn:hover { background: ${RC.accentHover}; }
    .header-bar { display: flex; align-items: flex-start; justify-content: space-between; }
    .logo-mark { font-size: 12px; font-weight: 900; color: ${RC.accent}; letter-spacing: -0.3px; padding: 4px 10px; border: 2px solid ${RC.accent}; border-radius: 6px; display: inline-block; }
    .sub-section-label { font-size: 11px; font-weight: 700; color: ${RC.textSecondary}; text-transform: uppercase; letter-spacing: 0.05em; margin: 20px 0 8px; }
    @media print {
      .print-btn { display: none !important; }
      body { padding: 20px 28px 32px; }
      .page-break { page-break-before: always; }
    }
  `;
}

// ── Section builder helpers ───────────────────────────────────────────────────
function sectionHtml(title, content, opts = {}) {
  const cls = opts.pageBreak ? 'section page-break' : 'section';
  return `<div class="${cls}"><h2>${title}</h2>${content}</div>`;
}

function tableHtml(headers, rows, footerRow) {
  const ths = headers.map(h => `<th>${h}</th>`).join("");
  const trs = rows.map(cells =>
    `<tr>${cells.map(c => `<td>${c ?? "—"}</td>`).join("")}</tr>`
  ).join("");
  const footer = footerRow
    ? `<tr class="tbl-footer">${footerRow.map(c => `<td>${c ?? ""}</td>`).join("")}</tr>`
    : "";
  return `<div class="tbl-wrap"><table><thead><tr>${ths}</tr></thead><tbody>${trs}${footer}</tbody></table></div>`;
}

// ── Section 1: Cover ──────────────────────────────────────────────────────────
function coverSection(data) {
  const { newR, oldR, generatedAt } = data;
  const nw = computeNetWorth(data);
  const monthlyIncome = newR?.monthly?.finalInHand || oldR?.monthly?.finalInHand;

  return `
    <div class="section">
      <div class="header-bar">
        <div>
          <div class="logo-mark">FinCalc</div>
          <h1 style="margin-top:12px">Financial Summary Report</h1>
          <div class="subtitle">Personal Finance Overview</div>
          <div class="date-line">Generated on ${fmtFullDate(generatedAt)}</div>
        </div>
      </div>
      <div class="stat-grid stat-grid-2" style="margin-top:28px">
        <div class="stat-box">
          <div class="stat-label">Net Worth</div>
          <div class="stat-value" style="color:${nw.netWorth >= 0 ? RC.textDark : RC.red}">${fmt(nw.netWorth)}</div>
          <div class="stat-sub">Assets ${fmt(nw.sipTotal + nw.stocksTotal + nw.holdingsTotal + nw.bankBalance)} &nbsp;·&nbsp; Liabilities ${fmt(nw.loanBalance)}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Monthly In-Hand</div>
          <div class="stat-value">${monthlyIncome ? fmt(monthlyIncome) : "—"}</div>
          <div class="stat-sub">${monthlyIncome ? "After tax and deductions" : "No salary configured"}</div>
        </div>
      </div>
    </div>
  `;
}

// ── Section 2: Income & Tax ───────────────────────────────────────────────────
function taxSection(data) {
  const { newR, oldR } = data;
  if (!newR && !oldR) return "";

  const both = newR && oldR;
  const newWins = both ? newR.monthly.finalInHand >= oldR.monthly.finalInHand : null;

  const headers = both
    ? ["", "New Regime", "Old Regime"]
    : ["", newR ? "New Regime" : "Old Regime"];

  const cell = (r, fn) => r ? fn(r) : "—";
  const rows = [
    ["Gross / CTC",      cell(newR, r => fmt(r.base)),           both && cell(oldR, r => fmt(r.base))].filter((_, i) => !both || i < 3),
    ["Total Tax",        cell(newR, r => `<span class="red">${fmt(r.totalTax)}</span>`), both && cell(oldR, r => `<span class="red">${fmt(r.totalTax)}</span>`)].filter((_, i) => !both || i < 3),
    ["Monthly In-Hand",  cell(newR, r => `<span class="bold green">${fmt(r.monthly.finalInHand)}</span>`), both && cell(oldR, r => `<span class="bold green">${fmt(r.monthly.finalInHand)}</span>`)].filter((_, i) => !both || i < 3),
  ];

  if (both) {
    rows.push(["Better Choice",
      newWins ? `<span class="regime-badge badge-green">Recommended</span>` : `<span class="regime-badge badge-red">Higher Tax</span>`,
      !newWins ? `<span class="regime-badge badge-green">Recommended</span>` : `<span class="regime-badge badge-red">Higher Tax</span>`,
    ]);
  }

  const properRows = rows.map(r => both ? [r[0], r[1], r[2]] : [r[0], r[1]]);

  return sectionHtml("Income &amp; Tax", tableHtml(headers, properRows), { pageBreak: true });
}

// ── Section 3: Investments ────────────────────────────────────────────────────
function investmentsSection(data) {
  const { sipItems = [], swpItems = [], sipResults = [], swpResults = [], sipCurrentValues = [] } = data;

  const investItems = sipItems.filter(i => i.id !== "__epf_auto__" && i.id !== "__nps_auto__");
  if (investItems.length === 0 && swpItems.length === 0) return "";

  let html = "";

  if (investItems.length > 0) {
    let totalCurrent = 0, totalFinal = 0;
    const rows = investItems.map(item => {
      const origIdx = sipItems.indexOf(item);
      const res = sipResults[origIdx] || {};
      const currentVal = sipCurrentValues[origIdx] || 0;
      const finalVal = res.finalValue || 0;
      totalCurrent += currentVal;
      totalFinal += finalVal;

      const mode = item.mode || "sip";
      const modeLabel = MODE_LABELS[mode] || mode.toUpperCase();
      const catLabel = item.category ? item.category.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase()) : "—";
      const contribution = mode === "fd"
        ? fmt(item.lumpsum || 0) + " lumpsum"
        : mode === "rd"
          ? fmt(item.monthlySIP || 0) + "/mo"
          : (item.lumpsum ? fmt(item.lumpsum) + " + " : "") + (item.monthlySIP ? fmt(item.monthlySIP) + "/mo" : "—");

      return [
        `<span class="bold">${esc(item.name)}</span>`,
        modeLabel,
        catLabel,
        contribution,
        item.rate ? item.rate + "%" : "—",
        item.years ? item.years + " yr" : "—",
        currentVal > 0 ? `<span class="green">${fmt(currentVal)}</span>` : "—",
        finalVal > 0 ? `<span class="bold">${fmt(finalVal)}</span>` : "—",
      ];
    });

    const footer = ["Total", "", "", "", "", "", `<span class="green">${fmt(totalCurrent)}</span>`, `<span class="bold">${fmt(totalFinal)}</span>`];
    html += tableHtml(["Name", "Type", "Category", "Contribution", "Rate", "Horizon", "Current Value", "Projected Final"], rows, footer);
  }

  if (swpItems.length > 0) {
    html += `<div class="sub-section-label">Systematic Withdrawal Plans (SWP)</div>`;
    const swpRows = swpItems.map((item, i) => {
      const res = swpResults[i] || {};
      const depletes = res.depletionYear ? `Depletes Yr ${res.depletionYear}` : `<span class="green">Survives ${item.years} yr</span>`;
      return [
        `<span class="bold">${esc(item.name)}</span>`,
        fmt(item.lumpsum || 0),
        fmt(item.monthlyWithdrawal || 0) + "/mo",
        item.years ? item.years + " yr" : "—",
        res.finalValue != null ? fmt(res.finalValue) : "—",
        depletes,
      ];
    });
    html += tableHtml(["Name", "Starting Corpus", "Monthly Withdrawal", "Duration", "Final Value", "Status"], swpRows);
  }

  return sectionHtml("Investments — SIP / FD / RD", html, { pageBreak: true });
}

// ── Section 4: Retirals ───────────────────────────────────────────────────────
function retiralsSection(data) {
  const { sipItems = [], sipResults = [] } = data;
  const retirals = sipItems.filter(i => i.id === "__epf_auto__" || i.id === "__nps_auto__");
  if (retirals.length === 0) return "";

  const rows = retirals.map(item => {
    const origIdx = sipItems.indexOf(item);
    const res = sipResults[origIdx] || {};
    return [
      `<span class="bold">${esc(item.name || (item.id === "__epf_auto__" ? "EPF" : "NPS"))}</span>`,
      item.id === "__epf_auto__" ? "EPF" : "NPS",
      fmt(item.monthlySIP || 0) + "/mo",
      item.years ? item.years + " yr" : "—",
      res.finalValue ? `<span class="bold">${fmt(res.finalValue)}</span>` : "—",
    ];
  });

  return sectionHtml("Retirals — EPF &amp; NPS", tableHtml(["Name", "Type", "Monthly Contribution", "Horizon", "Estimated Corpus"], rows));
}

// ── Section 5: Loans ──────────────────────────────────────────────────────────
function loansSection(data) {
  const { loanItems = [], loanResults = [] } = data;
  if (loanItems.length === 0) return "";

  let totalEMI = 0;
  const rows = loanItems.map((item, i) => {
    const res = loanResults[i] || {};
    const emi = res.emi || 0;
    totalEMI += emi;
    const interestSaved = res.interestSaved > 0 ? `<span class="green">${fmt(res.interestSaved)}</span>` : "—";
    return [
      `<span class="bold">${esc(item.name)}</span>`,
      fmt(item.loanAmount || 0),
      (item.annualRate || 0) + "% p.a.",
      (item.years || 0) + " yr",
      `<span class="red">${fmt(emi)}/mo</span>`,
      res.paidOffMonth || "—",
      interestSaved,
    ];
  });

  const footer = ["Total EMI", "", "", "", `<span class="red">${fmt(totalEMI)}/mo</span>`, "", ""];

  return sectionHtml("Loans &amp; EMI", tableHtml(
    ["Name", "Loan Amount", "Rate", "Tenure", "Monthly EMI", "Paid Off By", "Interest Saved"],
    rows, footer
  ), { pageBreak: true });
}

// ── Section 6: Holdings & Net Worth ──────────────────────────────────────────
function holdingsSection(data) {
  const { holdings = {}, stockPriceMap = {}, sipCurrentValues = [], sipItems = [], loanItems = [], loanResults = [], bankBalance = 0 } = data;
  const nw = computeNetWorth(data);
  const totalAssets = nw.sipTotal + nw.stocksTotal + nw.holdingsTotal + nw.bankBalance;
  const totalLiab = nw.loanBalance;
  const grand = totalAssets + totalLiab;

  // Assets bar
  const assetsPct = grand > 0 ? Math.round((totalAssets / grand) * 100) : 100;
  const liabPct = 100 - assetsPct;

  const barHtml = `
    <div class="net-worth-bar-wrap">
      ${assetsPct > 0 ? `<div class="net-worth-bar-assets" style="width:${assetsPct}%">${assetsPct > 10 ? "Assets" : ""}</div>` : ""}
      ${liabPct > 0 ? `<div class="net-worth-bar-liabilities" style="width:${liabPct}%">${liabPct > 10 ? "Loans" : ""}</div>` : ""}
    </div>
    <div class="nw-legend">
      <span><span class="nw-dot" style="background:${RC.accent}"></span>Assets <strong>${fmt(totalAssets)}</strong></span>
      ${totalLiab > 0 ? `<span><span class="nw-dot" style="background:${RC.red}"></span>Liabilities <strong>${fmt(totalLiab)}</strong></span>` : ""}
      <span><strong>Net Worth: ${fmt(nw.netWorth)}</strong></span>
    </div>
  `;

  // Holdings breakdown by category
  const holdingsByCat = {};
  (holdings.items || []).forEach(it => {
    const cat = it.category || "other";
    holdingsByCat[cat] = (holdingsByCat[cat] || 0) + (it.amount || 0);
  });

  // Add SIP totals as a row
  const investmentSipTotal = sipCurrentValues.reduce((s, v, i) => {
    const item = sipItems[i];
    if (item && item.id !== "__epf_auto__" && item.id !== "__nps_auto__") return s + (v || 0);
    return s;
  }, 0);
  const retiralsTotal = sipCurrentValues.reduce((s, v, i) => {
    const item = sipItems[i];
    if (item && (item.id === "__epf_auto__" || item.id === "__nps_auto__")) return s + (v || 0);
    return s;
  }, 0);

  const holdingsRows = [];
  if (investmentSipTotal > 0) holdingsRows.push(["Mutual Funds / SIP / FD", `${sipItems.filter(i => i.id !== "__epf_auto__" && i.id !== "__nps_auto__").length} instrument(s)`, `<span class="bold">${fmt(investmentSipTotal)}</span>`]);
  if (retiralsTotal > 0) holdingsRows.push(["EPF / NPS", `${sipItems.filter(i => i.id === "__epf_auto__" || i.id === "__nps_auto__").length} account(s)`, `<span class="bold">${fmt(retiralsTotal)}</span>`]);
  if (nw.stocksTotal > 0) holdingsRows.push(["Direct Stocks", `${(holdings.stocks || []).length} stock(s)`, `<span class="bold">${fmt(nw.stocksTotal)}</span>`]);
  if (bankBalance > 0) holdingsRows.push(["Bank Balance", "Savings / Current", `<span class="bold">${fmt(bankBalance)}</span>`]);

  Object.entries(holdingsByCat).forEach(([cat, amt]) => {
    if (amt > 0) holdingsRows.push([CAT_LABELS[cat] || cat, "—", `<span class="bold">${fmt(amt)}</span>`]);
  });

  if (totalLiab > 0) holdingsRows.push([`<span class="red">Outstanding Loans</span>`, `${loanItems.length} loan(s)`, `<span class="red">-${fmt(totalLiab)}</span>`]);

  let html = barHtml + tableHtml(["Category", "Items", "Total Value"], holdingsRows);

  // Direct stocks table
  const stocks = holdings.stocks || [];
  if (stocks.length > 0) {
    html += `<div class="sub-section-label">Direct Stock Holdings</div>`;
    const stockRows = stocks.map(st => {
      const price = stockPriceMap[st.symbol]?.priceINR;
      const currentVal = price != null ? price * (st.units || 0) : null;
      const costBasis = (st.avgCost || 0) * (st.units || 0);
      const gainLoss = currentVal != null ? currentVal - costBasis : null;
      return [
        `<span class="bold">${esc(st.symbol)}</span>`,
        (st.units || 0).toLocaleString("en-IN"),
        st.avgCost ? fmt(st.avgCost) : "—",
        price ? fmt(price) : `<span class="muted">Cached</span>`,
        currentVal != null ? `<span class="bold">${fmt(currentVal)}</span>` : fmt(costBasis),
        gainLoss != null ? (gainLoss >= 0 ? `<span class="green">+${fmt(gainLoss)}</span>` : `<span class="red">${fmt(gainLoss)}</span>`) : "—",
      ];
    });
    html += tableHtml(["Symbol", "Units", "Avg Cost", "Current Price", "Current Value", "Gain / Loss"], stockRows);
  }

  return sectionHtml("Holdings &amp; Net Worth", html, { pageBreak: true });
}

// ── Section 7: Policy & Insurance Plans ──────────────────────────────────────
const POLICY_TYPE_LABELS = {
  endowment: "Endowment",
  ulip:      "ULIP",
  term:      "Term",
  fd_bond:   "FD / Bond",
};
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function policiesSection(data) {
  const { policyItems = [], policyResults = {} } = data;
  if (policyItems.length === 0) return "";

  const nowDecYear = new Date().getFullYear() + new Date().getMonth() / 12;

  let totalAnnualPremium = 0;
  const FREQ_ANNUAL = { Monthly: 12, Quarterly: 4, "Half-yearly": 2, Yearly: 1 };

  const rows = policyItems.map(pol => {
    const res = policyResults[pol.id] ?? {};
    const cashRows = res.rows ?? [];

    const paidSoFar = cashRows
      .filter(r => r.label === "Investment" && r.decYear <= nowDecYear)
      .reduce((s, r) => s + Math.abs(r.amount ?? 0), 0);

    const matDate = res.calculatedMaturityDate;
    const matDateStr = matDate
      ? `${MON[matDate.month] ?? "?"} ${matDate.year}`
      : "—";

    const xirr = res.xirr;
    const xirrStr = xirr != null && isFinite(xirr) && xirr !== 0
      ? pct(xirr * 100)
      : "—";

    const startStr = pol.invStartY
      ? `${MON[(pol.invStartM || 1) - 1]} ${pol.invStartY}`
      : "—";

    const annualFactor = FREQ_ANNUAL[pol.frequency] ?? 1;
    totalAnnualPremium += (pol.invAmount || 0) * annualFactor;

    return [
      `<span class="bold">${esc(pol.name)}</span>`,
      esc(POLICY_TYPE_LABELS[pol.policyType] || pol.policyType),
      `${fmt(pol.invAmount || 0)} / ${pol.frequency || "Yearly"}`,
      startStr,
      pol.invCount ? `${pol.invCount} premiums` : "—",
      paidSoFar > 0 ? fmt(paidSoFar) : "—",
      pol.maturityAmount > 0 ? fmt(pol.maturityAmount) : "—",
      matDateStr,
      xirrStr,
    ];
  });

  const footer = [
    "Total",
    `${policyItems.length} policy / plan(s)`,
    totalAnnualPremium > 0 ? fmt(totalAnnualPremium) + " / yr (est.)" : "",
    "", "", "", "", "", "",
  ];

  return sectionHtml(
    "Policy &amp; Insurance Plans",
    tableHtml(
      ["Name", "Type", "Premium", "Start", "Duration", "Paid So Far", "Maturity Amount", "Maturity Date", "XIRR"],
      rows,
      footer
    )
  );
}

// ── Section 8: Goals ─────────────────────────────────────────────────────────
function goalsSection(data, opts) {
  const { goals = [] } = data;
  if (!opts.includeGoals || goals.length === 0) return "";

  const rows = goals.map(g => {
    const isRetirement = g.type === "retirement";
    const target = isRetirement ? (g.targetAmount || 0) : (g.targetAmount || 0);
    const dateStr = isRetirement ? g.retirementDate : g.targetDate;
    return [
      `<span class="bold">${esc(g.name)}</span>`,
      isRetirement ? "Retirement" : "Target",
      target > 0 ? fmt(target) : "—",
      dateStr ? fmtDate(dateStr) : "—",
    ];
  });

  return sectionHtml("Goals", tableHtml(["Goal", "Type", "Target Amount", "Target Date"], rows));
}

// ── Main export ───────────────────────────────────────────────────────────────
export function generateFinancialReport(data, opts = {}) {
  const sections = [
    coverSection(data),
    taxSection(data),
    investmentsSection(data),
    retiralsSection(data),
    loansSection(data),
    policiesSection(data),
    holdingsSection(data),
    goalsSection(data, opts),
  ].filter(Boolean).join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Financial Report — FinCalc</title>
  <style>${getStyles()}</style>
</head>
<body>
  <button class="print-btn" onclick="window.print()">${PRINT_SVG} Print / Save as PDF</button>
  ${sections}
</body>
</html>`;
}
