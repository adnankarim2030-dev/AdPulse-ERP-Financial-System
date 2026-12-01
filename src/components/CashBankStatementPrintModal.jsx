import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Printer, Download, FileText, X } from "lucide-react";

function amountInWords(num) {
  const n = Math.round(Math.abs(Number(num) || 0));
  if (n === 0) return "Zero Rupees Only";
  const a = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const inWordsHelper = (val) => {
    if (val < 20) return a[val];
    const digit = val % 10;
    return b[Math.floor(val / 10)] + (digit ? " " + a[digit] : "");
  };
  let str = "";
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const hundred = Math.floor((n % 1000) / 100);
  const rem = n % 100;
  if (crore) str += inWordsHelper(crore) + " Crore ";
  if (lakh) str += inWordsHelper(lakh) + " Lakh ";
  if (thousand) str += inWordsHelper(thousand) + " Thousand ";
  if (hundred) str += inWordsHelper(hundred) + " Hundred ";
  if (rem) str += inWordsHelper(rem) + " ";
  const prefix = Number(num) < 0 ? "Negative " : "";
  return prefix + str.trim() + " Rupees Only";
}

function pageContentHeightMm(size, orientation, marginStr) {
  const dims = {
    A4: [210, 297],
    Letter: [215.9, 279.4],
    Legal: [215.9, 355.6],
  };
  const [w, h] = dims[size] || dims.A4;
  const pageH = orientation === "landscape" ? w : h;
  const m = parseFloat(marginStr) || 0;
  return Math.max(100, pageH - m * 2);
}

function formatAsOfDate(dateStr) {
  const raw = dateStr || new Date().toISOString().slice(0, 10);
  const dt = new Date(raw);
  if (isNaN(dt.getTime())) return raw;
  const day = dt.getDate();
  const suffix = (day % 10 === 1 && day !== 11) ? "st" : (day % 10 === 2 && day !== 12) ? "nd" : (day % 10 === 3 && day !== 13) ? "rd" : "th";
  const month = dt.toLocaleDateString("en-GB", { month: "long" }).toUpperCase();
  const year = dt.getFullYear();
  return `${day}${suffix} ${month} ${year}`;
}

function formatShortCashDate(dateStr) {
  if (!dateStr) return "—";
  const dt = new Date(dateStr);
  if (isNaN(dt.getTime())) return dateStr;
  const day = dt.getDate();
  const mon = dt.toLocaleDateString("en-GB", { month: "short" });
  const yr = String(dt.getFullYear()).slice(-2);
  return `${day}-${mon}-${yr}`;
}

function buildCashSummaryVaults(vaultBreakdown, accountObj, closingBalance) {
  if (Array.isArray(vaultBreakdown) && vaultBreakdown.length > 0) {
    return vaultBreakdown.map(v => ({
      id: v.id,
      bankName: v.bankName,
      balance: Number(v.balance) || 0
    }));
  }
  if (accountObj) {
    return [{
      id: accountObj.id || "cash-vault",
      bankName: accountObj.bankName || "Petty Cash",
      balance: Number(closingBalance) || 0
    }];
  }
  return [];
}

function isOpeningRowFlag(row) {
  return Boolean(row && (row.isBroughtForward || row.isOpeningRow || String(row.reference || "").startsWith("OB-")));
}

export function exportCashBankStatementToExcel({
  accountLabel,
  accountObj,
  dateFrom,
  dateTo,
  openingBalance,
  totalDeposits,
  totalPayments,
  closingBalance,
  rows = [],
  vaultBreakdown = [],
  pdcProjection = null,
  isCashSheet = false
}) {
  const pkr = (val) => "PKR " + (Number(val) || 0).toLocaleString("en-PK", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const safeName = (accountLabel || "Cash_Bank_Ledger").replace(/[^a-zA-Z0-9]/g, "_");
  const periodText = (dateFrom || dateTo) ? `${dateFrom || "Start"} to ${dateTo || "Present"}` : "All Dates (Complete Ledger)";

  if (isCashSheet) {
    const cashVaults = buildCashSummaryVaults(vaultBreakdown, accountObj, closingBalance);
    const totalCash = cashVaults.length > 0
      ? cashVaults.reduce((s, v) => s + (Number(v.balance) || 0), 0)
      : (Number(closingBalance) || 0);
    const asOfText = `As of ${formatAsOfDate(dateTo)}`;
    const headerRowCount = Math.max(3, cashVaults.length + 1);

    let topRowsHtml = "";
    for (let i = 0; i < headerRowCount; i++) {
      let leftCell = `<td colspan="4" style="border:none; text-align:center;"></td>`;
      if (i === 0) {
        leftCell = `<td colspan="4" style="border:none; text-align:center; font-size:15pt; font-weight:bold; color:#000000; padding:4px;">Adpulse IMC (Pvt.) Ltd</td>`;
      } else if (i === 1) {
        leftCell = `<td colspan="4" style="border:none; text-align:center; font-size:13pt; font-weight:bold; color:#000000; padding:3px;">CASH SHEET</td>`;
      } else if (i === 2) {
        leftCell = `<td colspan="4" style="border:none; text-align:center; font-size:11pt; font-weight:bold; color:#000000; padding:3px;">${asOfText}${dateFrom ? ` (From ${formatShortCashDate(dateFrom)})` : ""}</td>`;
      }

      let rightCells = `<td colspan="2" style="border:none;"></td><td colspan="2" style="border:none;"></td>`;
      if (i < cashVaults.length) {
        const v = cashVaults[i];
        rightCells = `
          <td colspan="2" style="border:1px solid #000000; text-align:center; font-weight:bold; font-size:11pt; padding:4px 8px; background:#FFFFFF;">${v.bankName}</td>
          <td colspan="2" style="border:1px solid #000000; text-align:right; font-weight:bold; font-size:11pt; padding:4px 8px; background:#FFFFFF; color:${v.balance < 0 ? "#DC2626" : "#000000"}; mso-number-format:'\\#\\,\\#\\#0';">${v.balance}</td>
        `;
      } else if (i === cashVaults.length) {
        rightCells = `
          <td colspan="2" style="border:1.5px solid #000000; text-align:center; font-weight:bold; font-size:12pt; padding:5px 8px; background:#F1F5F9;">Total Cash</td>
          <td colspan="2" style="border:1.5px solid #000000; text-align:right; font-weight:bold; font-size:12pt; padding:5px 8px; background:#F1F5F9; color:${totalCash < 0 ? "#DC2626" : "#000000"}; mso-number-format:'\\#\\,\\#\\#0';">${totalCash}</td>
        `;
      }
      topRowsHtml += `<tr>${leftCell}${rightCells}</tr>`;
    }

    let cashHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="UTF-8"></head>
      <body>
        <table style="border-collapse:collapse; font-family:Calibri, sans-serif; font-size:11pt;">
          ${topRowsHtml}
          <tr><td colspan="8" style="height:10px; border:none;"></td></tr>
          <tr style="background:#8DB4E2; color:#FFFFFF; font-weight:bold; text-align:center;">
            <th style="border:1px solid #000000; padding:6px;">Sr. No</th>
            <th style="border:1px solid #000000; padding:6px;">Date</th>
            <th style="border:1px solid #000000; padding:6px;">Description</th>
            <th style="border:1px solid #000000; padding:6px;">Office</th>
            <th style="border:1px solid #000000; padding:6px;">Category / Ref</th>
            <th style="border:1px solid #000000; padding:6px;">Paid</th>
            <th style="border:1px solid #000000; padding:6px;">Receive</th>
            <th style="border:1px solid #000000; padding:6px;">Balance</th>
          </tr>
    `;

    rows.forEach((r, idx) => {
      const isOp = isOpeningRowFlag(r);
      const paidVal = !isOp && r.credit > 0 ? r.credit : "";
      const recvVal = !isOp && r.debit > 0 ? r.debit : "";
      cashHtml += `
        <tr style="${isOp ? "background:#F8FAFC; font-weight:bold;" : ""}">
          <td style="border:1px solid #000000; text-align:center; padding:4px;">${idx + 1}</td>
          <td style="border:1px solid #000000; text-align:center; padding:4px;">${formatShortCashDate(r.date)}</td>
          <td style="border:1px solid #000000; padding:4px 6px;">${r.description || "—"}${r.memo && r.memo !== r.description ? ` (${r.memo})` : ""}</td>
          <td style="border:1px solid #000000; text-align:center; padding:4px;">${r.bankName || "—"}</td>
          <td style="border:1px solid #000000; text-align:center; font-family:monospace; padding:4px;">${r.reference || "—"}</td>
          <td style="border:1px solid #000000; text-align:right; padding:4px 6px; mso-number-format:'\\#\\,\\#\\#0';">${paidVal}</td>
          <td style="border:1px solid #000000; text-align:right; padding:4px 6px; mso-number-format:'\\#\\,\\#\\#0';">${recvVal}</td>
          <td style="border:1px solid #000000; text-align:right; font-weight:bold; padding:4px 6px; mso-number-format:'\\#\\,\\#\\#0';">${r.runningBalance || 0}</td>
        </tr>
      `;
    });

    cashHtml += `
          <tr style="background:#EFF6FF; font-weight:bold;">
            <td colspan="5" style="border:1px solid #000000; text-align:right; padding:6px;">TOTAL</td>
            <td style="border:1px solid #000000; text-align:right; padding:6px; mso-number-format:'\\#\\,\\#\\#0';">${totalPayments}</td>
            <td style="border:1px solid #000000; text-align:right; padding:6px; mso-number-format:'\\#\\,\\#\\#0';">${totalDeposits}</td>
            <td style="border:1px solid #000000; text-align:right; padding:6px; mso-number-format:'\\#\\,\\#\\#0';">${closingBalance}</td>
          </tr>
        </table>
      </body>
      </html>
    `;

    const blob = new Blob([cashHtml], { type: "application/vnd.ms-excel" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `AdPulse_Cash_Sheet_${safeName}_${new Date().toISOString().slice(0, 10)}.xls`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return;
  }

  let vaultBreakdownHtml = "";
  if (Array.isArray(vaultBreakdown) && vaultBreakdown.length > 0) {
    vaultBreakdownHtml = `
        <tr><td colspan="8" style="height:8px; border:none;"></td></tr>
        <tr style="background:#0F766E; color:#FFFFFF; font-weight:bold;">
          <th colspan="5" style="text-align:left; padding:6px;">INDIVIDUAL AVAILABLE BALANCES BREAKDOWN (${vaultBreakdown.length} VAULTS / ACCOUNTS)</th>
          <th colspan="3" style="text-align:right; padding:6px;">AVAILABLE BALANCE (PKR)</th>
        </tr>
        ${vaultBreakdown.map(v => `
        <tr style="background:#F0FDFA;">
          <td colspan="5" style="padding:5px 8px; font-weight:bold; color:#0F172A;">${v.bankName}${v.accountType ? ` (${v.accountType})` : ""}</td>
          <td colspan="3" style="padding:5px 8px; text-align:right; font-weight:bold; color:${v.balance >= 0 ? "#0F766E" : "#DC2626"}; mso-number-format:'\\#\\,\\#\\#0';">${v.balance}</td>
        </tr>
        `).join("")}
        <tr style="background:#CCFBF1; font-weight:bold;">
          <td colspan="5" style="padding:6px 8px; text-align:right; color:#115E59;">COMBINED TOTAL AVAILABLE BALANCE</td>
          <td colspan="3" style="padding:6px 8px; text-align:right; color:#115E59; font-size:12pt; mso-number-format:'\\#\\,\\#\\#0';">${vaultBreakdown.reduce((s, v) => s + (Number(v.balance) || 0), 0)}</td>
        </tr>
        <tr><td colspan="8" style="height:8px; border:none;"></td></tr>
    `;
  }

  let pdcProjectionHtml = "";
  if (pdcProjection && pdcProjection.pendingCount > 0) {
    pdcProjectionHtml = `
        <tr><td colspan="8" style="height:8px; border:none;"></td></tr>
        <tr style="background:#FEF3C7; font-weight:bold;">
          <td colspan="5" style="padding:6px 8px; text-align:right; color:#92400E;">
            PENDING PDCs (${pdcProjection.pendingCount} Chq${pdcProjection.pendingCount > 1 ? "s" : ""}): In-Hand (+) ${pkr(pdcProjection.pendingRvTotal)} | Issued (-) ${pkr(pdcProjection.pendingPvTotal)}
          </td>
          <td colspan="3" style="padding:6px 8px; text-align:right; color:#B45309; mso-number-format:'\\#\\,\\#\\#0';">${(pdcProjection.pendingRvTotal || 0) - (pdcProjection.pendingPvTotal || 0)}</td>
        </tr>
        <tr style="background:#ECFDF5; font-weight:bold;">
          <td colspan="5" style="padding:7px 8px; text-align:right; color:#065F46; font-size:11.5pt;">PROJECTED AVAILABLE BALANCE AFTER PENDING PDC CLEARANCE</td>
          <td colspan="3" style="padding:7px 8px; text-align:right; color:${pdcProjection.projectedBalance >= 0 ? "#065F46" : "#DC2626"}; font-size:12pt; mso-number-format:'\\#\\,\\#\\#0';">${pdcProjection.projectedBalance}</td>
        </tr>
    `;
  }

  let html = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
    <head><meta charset="UTF-8"></head>
    <body>
      <table border="1" style="border-collapse:collapse; font-family:Calibri, sans-serif; font-size:11pt;">
        <tr>
          <th colspan="8" style="background:#0F172A; color:#FFFFFF; font-size:14pt; padding:8px; text-align:center;">
            AdPulse IMC (Private) Ltd — CASH &amp; BANK ACCOUNT STATEMENT
          </th>
        </tr>
        <tr>
          <td colspan="4"><b>Account / Vault:</b> ${accountLabel}</td>
          <td colspan="4"><b>Statement Period:</b> ${periodText}</td>
        </tr>
        ${accountObj ? `
        <tr>
          <td colspan="4"><b>Account Title:</b> ${accountObj.accountTitle || accountObj.bankName || "—"} | <b>A/C No:</b> ${accountObj.accountNumber || "N/A"}</td>
          <td colspan="4"><b>Branch:</b> ${accountObj.branch || "Karachi"} | <b>Type:</b> ${accountObj.accountType || "Bank Account"}</td>
        </tr>
        ` : ""}
        <tr>
          <td colspan="2"><b>Opening Balance (B/F):</b> ${pkr(openingBalance)}</td>
          <td colspan="2"><b>Total Deposits (In +):</b> ${pkr(totalDeposits)}</td>
          <td colspan="2"><b>Total Payments (Out -):</b> ${pkr(totalPayments)}</td>
          <td colspan="2"><b>Closing Balance:</b> <b>${pkr(closingBalance)}</b></td>
        </tr>
        ${vaultBreakdownHtml}
        <tr style="background:#F1F5F9; font-weight:bold; text-align:center;">
          <th>S.NO</th>
          <th>DATE</th>
          <th>VOUCHER / REF #</th>
          <th>ACCOUNT / VAULT</th>
          <th>PARTICULARS / DESCRIPTION</th>
          <th>DEPOSIT / IN (PKR)</th>
          <th>PAYMENT / OUT (PKR)</th>
          <th>RUNNING BALANCE (PKR)</th>
        </tr>
  `;

  rows.forEach((r, idx) => {
    const isOp = isOpeningRowFlag(r);
    html += `
      <tr style="${isOp ? "background:#FFFBEB; font-weight:bold;" : ""}">
        <td style="text-align:center;">${r.isBroughtForward ? "—" : idx + 1}</td>
        <td style="text-align:center;">${r.date || "—"}</td>
        <td style="text-align:center; font-family:monospace;">${r.reference || "—"}</td>
        <td>${r.bankName || "—"}</td>
        <td>${r.description || "—"}${r.memo && r.memo !== r.description ? ` (${r.memo})` : ""}</td>
        <td style="text-align:right; mso-number-format:'\\#\\,\\#\\#0';">${!isOp && r.debit > 0 ? r.debit : 0}</td>
        <td style="text-align:right; mso-number-format:'\\#\\,\\#\\#0';">${!isOp && r.credit > 0 ? r.credit : 0}</td>
        <td style="text-align:right; font-weight:bold; mso-number-format:'\\#\\,\\#\\#0';">${r.runningBalance || 0}</td>
      </tr>
    `;
  });

  html += `
        <tr style="background:#F8FAFC; font-weight:bold;">
          <td colspan="5" style="text-align:right;">PERIOD TOTALS</td>
          <td style="text-align:right; mso-number-format:'\\#\\,\\#\\#0';">${totalDeposits}</td>
          <td style="text-align:right; mso-number-format:'\\#\\,\\#\\#0';">${totalPayments}</td>
          <td style="text-align:right; mso-number-format:'\\#\\,\\#\\#0';">${closingBalance}</td>
        </tr>
        ${pdcProjectionHtml}
      </table>
    </body>
    </html>
  `;

  const blob = new Blob([html], { type: "application/vnd.ms-excel" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Cash_Bank_Statement_${safeName}_${new Date().toISOString().slice(0, 10)}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function CashBankStatementPrintModal({
  accountLabel,
  accountObj,
  dateFrom,
  dateTo,
  openingBalance = 0,
  totalDeposits = 0,
  totalPayments = 0,
  closingBalance = 0,
  rows = [],
  vaultBreakdown = [],
  pdcProjection = null,
  isCashSheet = false,
  onClose
}) {
  const [sheetFormat, setSheetFormat] = useState(isCashSheet ? "cash_sheet" : "bank_statement");
  const [pageSize, setPageSize] = useState("A4");
  const [pageOrientation, setPageOrientation] = useState("portrait");
  const [pageMargin, setPageMargin] = useState("8mm");
  const [printScale, setPrintScale] = useState("100%");
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const printRef = useRef(null);

  useEffect(() => {
    setSheetFormat(isCashSheet ? "cash_sheet" : "bank_statement");
  }, [isCashSheet]);

  const isBossCashSheet = sheetFormat === "cash_sheet";

  const pkr = (val) => "PKR " + (Number(val) || 0).toLocaleString("en-PK", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const numFmt = (val) => (Number(val) || 0).toLocaleString("en-PK", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const fmtDate = (d) => {
    if (!d) return "—";
    try {
      const dt = new Date(d);
      if (isNaN(dt.getTime())) return d;
      return dt.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    } catch {
      return d;
    }
  };

  const periodDisplay = (dateFrom || dateTo)
    ? `${dateFrom ? fmtDate(dateFrom) : "Beginning"} to ${dateTo ? fmtDate(dateTo) : "Present"}`
    : "All Dates (Complete Ledger)";

  const stmtCode = accountObj?.accountNumber
    ? `CB-${String(accountObj.accountNumber).slice(-6).toUpperCase()}`
    : `CB-${new Date().getFullYear().toString().slice(-2)}-ALL`;

  const cashVaultsSummary = buildCashSummaryVaults(vaultBreakdown, accountObj, closingBalance);
  const totalCashSummary = cashVaultsSummary.length > 0
    ? cashVaultsSummary.reduce((s, v) => s + (Number(v.balance) || 0), 0)
    : (Number(closingBalance) || 0);

  const handleExportPDF = () => {
    const printEl = printRef.current;
    if (!printEl || isExportingPdf) return;
    const safeName = (accountLabel || "Cash_Bank_Statement").replace(/[^a-zA-Z0-9]/g, "_");
    const filePrefix = isBossCashSheet ? "AdPulse_Cash_Sheet" : "Cash_Bank_Statement";
    const filename = `${filePrefix}_${safeName}_${new Date().toISOString().slice(0, 10)}.pdf`;

    const buildPaginatedPdfContainer = () => {
      const dims = {
        A4: [210, 297],
        Letter: [215.9, 279.4],
        Legal: [215.9, 355.6],
      };
      const [rawW, rawH] = dims[pageSize] || dims.A4;
      const pdfPageW = pageOrientation === "landscape" ? rawH : rawW;
      const pdfPageH = pageOrientation === "landscape" ? rawW : rawH;
      const pdfMarginMm = 6;
      const usableW = pdfPageW - pdfMarginMm * 2;
      const usableH = pdfPageH - pdfMarginMm * 2;
      const renderWidthPx = Math.max(760, printEl.offsetWidth || 820);
      const maxPageHeightPx = Math.floor((usableH / usableW) * renderWidthPx) - 34;
      const pagePadTopBottomPx = 28; // 14px top + 14px bottom
      const contHeaderHeightPx = 24;

      const getOuterHeight = (el) => {
        if (!el) return 0;
        const st = window.getComputedStyle(el);
        const mt = parseFloat(st.marginTop) || 0;
        const mb = parseFloat(st.marginBottom) || 0;
        return Math.ceil(el.getBoundingClientRect().height + mt + mb);
      };

      const mainSection = printEl.firstElementChild;
      const ledgerTable = mainSection?.querySelector('table[data-main-ledger-table="true"]');
      const signaturesEl = printEl.querySelector(".print-signatures");

      if (!mainSection || !ledgerTable) return null;

      const children = Array.from(mainSection.children);
      const tableIdx = children.indexOf(ledgerTable);
      const beforeTableNodes = tableIdx >= 0 ? children.slice(0, tableIdx) : [];
      const afterTableNodes = tableIdx >= 0 ? children.slice(tableIdx + 1) : [];

      const theadEl = ledgerTable.querySelector("thead");
      const colgroupEl = ledgerTable.querySelector("colgroup");
      const tbodyRows = Array.from(ledgerTable.querySelectorAll("tbody > tr"));

      const headerHeightPx = beforeTableNodes.reduce((sum, el) => sum + getOuterHeight(el), 0);
      const theadHeightPx = theadEl ? Math.ceil(theadEl.getBoundingClientRect().height) : 28;
      const afterNodesHeightPx = afterTableNodes.reduce((sum, el) => sum + getOuterHeight(el), 0);
      const sigHeightPx = signaturesEl ? getOuterHeight(signaturesEl) + 12 : 0;
      const totalFooterHeightPx = afterNodesHeightPx + sigHeightPx;

      // Split table rows cleanly into pages so NO row is ever sliced across pages
      const rowPages = [];
      let currentRows = [];
      let usedHeight = pagePadTopBottomPx + headerHeightPx + theadHeightPx + 12;

      tbodyRows.forEach((tr) => {
        const rowH = Math.ceil(tr.getBoundingClientRect().height) || 24;
        if (currentRows.length > 0 && usedHeight + rowH > maxPageHeightPx) {
          rowPages.push({ rows: currentRows, usedHeight });
          currentRows = [tr];
          usedHeight = pagePadTopBottomPx + contHeaderHeightPx + theadHeightPx + 14 + rowH;
        } else {
          currentRows.push(tr);
          usedHeight += rowH;
        }
      });

      if (currentRows.length > 0 || rowPages.length === 0) {
        rowPages.push({ rows: currentRows, usedHeight });
      }

      const lastPage = rowPages[rowPages.length - 1];
      const footerFitsOnLastPage = (lastPage.usedHeight + totalFooterHeightPx) <= maxPageHeightPx;
      const totalPages = footerFitsOnLastPage ? rowPages.length : rowPages.length + 1;

      const host = document.createElement("div");
      host.className = "statement-print-portal";
      host.style.position = "fixed";
      host.style.left = "-100000px";
      host.style.top = "0";
      host.style.width = `${renderWidthPx}px`;
      host.style.background = "#ffffff";
      host.style.zIndex = "-1";
      host.style.pointerEvents = "none";

      // Copy modal scoped CSS so blue Cash Sheet header & exact borders match 1:1
      const styleEl = document.createElement("style");
      styleEl.textContent = `
        .pdf-paginated-root { width: ${renderWidthPx}px; background: #ffffff; color: #000000; font-family: 'Calibri', 'Inter', sans-serif; box-sizing: border-box; }
        .pdf-paginated-root .pdf-page-chunk { width: ${renderWidthPx}px; padding: 14px 18px; background: #ffffff; color: #000000; box-sizing: border-box; }
        .pdf-paginated-root table { width: 100% !important; max-width: 100% !important; table-layout: fixed !important; border-collapse: collapse !important; border: 1px solid #000000 !important; }
        .pdf-paginated-root th { font-size: 9px !important; padding: 5px 4px !important; text-align: center !important; vertical-align: middle !important; font-weight: 700 !important; background: #FFFFFF !important; color: #000000 !important; border: 1px solid #000000 !important; text-transform: uppercase !important; }
        .pdf-paginated-root table.cash-sheet-ledger-table th { background: #8DB4E2 !important; color: #FFFFFF !important; text-transform: none !important; font-size: 9.5px !important; padding: 6px 4px !important; }
        .pdf-paginated-root table.cash-sheet-summary-table td { font-size: 10px !important; padding: 4px 8px !important; }
        .pdf-paginated-root td { font-size: 9px !important; padding: 4px 5px !important; vertical-align: middle !important; border: 1px solid #000000 !important; color: #000000 !important; word-break: break-word !important; }
      `;
      host.appendChild(styleEl);

      const root = document.createElement("div");
      root.className = "pdf-paginated-root";

      rowPages.forEach((pageObj, pIdx) => {
        const chunk = document.createElement("div");
        chunk.className = "pdf-page-chunk";
        const isFinalChunk = (pIdx === rowPages.length - 1) && footerFitsOnLastPage;
        if (!isFinalChunk) {
          chunk.style.pageBreakAfter = "always";
          chunk.style.breakAfter = "page";
        }

        if (pIdx === 0) {
          beforeTableNodes.forEach((node) => chunk.appendChild(node.cloneNode(true)));
        } else {
          // Subtle continuation header bar on Page 2+
          const contHeader = document.createElement("div");
          contHeader.style.cssText = "display:flex; justify-content:space-between; align-items:center; font-size:9.5px; font-weight:700; color:#334155; margin-bottom:6px; padding-bottom:3px; border-bottom:1px solid #CBD5E1;";
          contHeader.innerHTML = `<span>Adpulse IMC (Pvt.) Ltd — ${isBossCashSheet ? "CASH SHEET" : (accountObj ? accountObj.bankName : accountLabel)}</span><span>Page ${pIdx + 1} of ${totalPages}</span>`;
          chunk.appendChild(contHeader);
        }

        const pageTable = document.createElement("table");
        pageTable.className = ledgerTable.className;
        pageTable.setAttribute("style", ledgerTable.getAttribute("style") || "");
        if (colgroupEl) pageTable.appendChild(colgroupEl.cloneNode(true));
        if (theadEl) pageTable.appendChild(theadEl.cloneNode(true));
        const pageTbody = document.createElement("tbody");
        pageObj.rows.forEach((tr) => pageTbody.appendChild(tr.cloneNode(true)));
        pageTable.appendChild(pageTbody);
        chunk.appendChild(pageTable);

        if (isFinalChunk) {
          afterTableNodes.forEach((node) => chunk.appendChild(node.cloneNode(true)));
          if (signaturesEl) {
            const sigClone = signaturesEl.cloneNode(true);
            sigClone.style.marginTop = "16px";
            chunk.appendChild(sigClone);
          }
        }

        root.appendChild(chunk);
      });

      if (!footerFitsOnLastPage) {
        const footerChunk = document.createElement("div");
        footerChunk.className = "pdf-page-chunk";
        const contHeader = document.createElement("div");
        contHeader.style.cssText = "display:flex; justify-content:space-between; align-items:center; font-size:9.5px; font-weight:700; color:#334155; margin-bottom:10px; padding-bottom:3px; border-bottom:1px solid #CBD5E1;";
        contHeader.innerHTML = `<span>Adpulse IMC (Pvt.) Ltd — ${isBossCashSheet ? "CASH SHEET" : (accountObj ? accountObj.bankName : accountLabel)}</span><span>Page ${totalPages} of ${totalPages}</span>`;
        footerChunk.appendChild(contHeader);
        afterTableNodes.forEach((node) => footerChunk.appendChild(node.cloneNode(true)));
        if (signaturesEl) {
          const sigClone = signaturesEl.cloneNode(true);
          sigClone.style.marginTop = "20px";
          footerChunk.appendChild(sigClone);
        }
        root.appendChild(footerChunk);
      }

      host.appendChild(root);
      document.body.appendChild(host);
      return { host, root, renderWidthPx };
    };

    const triggerPdf = () => {
      if (window.html2pdf) {
        setIsExportingPdf(true);
        const built = buildPaginatedPdfContainer();
        const targetEl = built ? built.root : printEl;
        const opt = {
          margin: 6,
          filename,
          image: { type: "jpeg", quality: 0.98 },
          html2canvas: {
            scale: 2,
            useCORS: true,
            ...(built ? { windowWidth: built.renderWidthPx } : {})
          },
          jsPDF: { unit: "mm", format: (pageSize || "A4").toLowerCase(), orientation: pageOrientation || "portrait" },
          pagebreak: { mode: ["css"] }
        };
        const cleanup = () => {
          if (built?.host && built.host.parentNode) {
            built.host.parentNode.removeChild(built.host);
          }
          setIsExportingPdf(false);
        };
        try {
          const worker = window.html2pdf().set(opt).from(targetEl).save();
          if (worker && typeof worker.then === "function") {
            worker.then(cleanup).catch(cleanup);
          } else {
            setTimeout(cleanup, 1500);
          }
        } catch {
          cleanup();
        }
      } else {
        window.print();
      }
    };

    if (window.html2pdf) {
      triggerPdf();
    } else {
      const script = document.createElement("script");
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js";
      script.onload = triggerPdf;
      script.onerror = () => window.print();
      document.head.appendChild(script);
    }
  };

  const handleExportExcel = () => {
    exportCashBankStatementToExcel({
      accountLabel,
      accountObj,
      dateFrom,
      dateTo,
      openingBalance,
      totalDeposits,
      totalPayments,
      closingBalance,
      rows,
      vaultBreakdown,
      pdcProjection,
      isCashSheet: isBossCashSheet
    });
  };

  const printAreaHeightMm = pageContentHeightMm(pageSize, pageOrientation, pageMargin);
  const printScaleFactor = parseInt(printScale) / 100;
  const printAreaScaledHeightMm = printAreaHeightMm / printScaleFactor;

  const modalContent = (
    <div className="modal-backdrop statement-print-portal" style={{ zIndex: 99999 }} onClick={onClose}>
      <style>{`
        @page {
          size: ${pageSize} ${pageOrientation};
          margin: ${pageMargin};
        }
        .statement-print-portal .print-area table {
          width: 100% !important;
          max-width: 100% !important;
          table-layout: fixed !important;
          border-collapse: collapse !important;
          border: 1px solid #000000 !important;
        }
        .statement-print-portal .print-area th {
          font-size: 9px !important;
          padding: 5px 4px !important;
          text-align: center !important;
          vertical-align: middle !important;
          font-weight: 700 !important;
          background: #FFFFFF !important;
          color: #000000 !important;
          border: 1px solid #000000 !important;
          text-transform: uppercase !important;
        }
        .statement-print-portal .print-area table.cash-sheet-ledger-table th {
          background: #8DB4E2 !important;
          color: #FFFFFF !important;
          text-transform: none !important;
          font-size: 9.5px !important;
          padding: 6px 4px !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .statement-print-portal .print-area table.cash-sheet-summary-table td {
          font-size: 10px !important;
          padding: 4px 8px !important;
        }
        .statement-print-portal .print-area td {
          font-size: 9px !important;
          padding: 4px 5px !important;
          vertical-align: middle !important;
          border: 1px solid #000000 !important;
          color: #000000 !important;
          word-break: break-word !important;
        }
        @media print {
          *, *::before, *::after {
            box-shadow: none !important;
            text-shadow: none !important;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            height: auto !important;
            width: 100% !important;
            overflow: visible !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #root {
            display: none !important;
          }
          .statement-print-portal {
            position: static !important;
            display: block !important;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            overflow: visible !important;
          }
          .statement-print-portal .no-print-header,
          .statement-print-portal .no-print,
          .statement-print-portal button {
            display: none !important;
          }
          .statement-print-portal .modal {
            box-shadow: none !important;
            border: none !important;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
            max-height: none !important;
            height: auto !important;
            background: #ffffff !important;
          }
          .statement-print-portal .print-wrapper {
            padding: 0 !important;
            margin: 0 !important;
            background: #ffffff !important;
            display: block !important;
          }
          .statement-print-portal .print-area {
            position: relative !important;
            left: 0 !important;
            top: 0 !important;
            padding: 4px 6px !important;
            border: none !important;
            box-shadow: none !important;
            border-radius: 0 !important;
            background: #ffffff !important;
            ${printScaleFactor !== 1 ? `zoom: ${printScaleFactor};` : ""}
            transform: none !important;
            width: 100% !important;
            max-width: 100% !important;
            min-height: auto !important;
            height: auto !important;
            display: block !important;
            box-sizing: border-box !important;
            margin: 0 !important;
            overflow: visible !important;
          }
          .statement-print-portal .print-area table {
            page-break-inside: auto !important;
            break-inside: auto !important;
          }
          .statement-print-portal .print-area thead {
            display: table-header-group !important;
          }
          .statement-print-portal .print-area tbody {
            display: table-row-group !important;
          }
          .statement-print-portal .print-area tfoot {
            display: table-footer-group !important;
          }
          .statement-print-portal .print-area tr,
          .statement-print-portal .print-area td,
          .statement-print-portal .print-area th {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .statement-print-portal .print-signatures,
          .statement-print-portal .invoice-footer-banner {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            margin-top: 18px !important;
          }
          .statement-print-portal .invoice-footer-banner {
            background: #A81C1C !important;
            background-image: linear-gradient(90deg, #A81C1C 0%, #1D3B4E 100%) !important;
            color: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            display: flex !important;
            visibility: visible !important;
            margin-top: 10px !important;
          }
        }
      `}</style>
      <div className="modal" style={{ width: 980, maxWidth: "98vw", maxHeight: "94vh", overflowY: "auto", background: "var(--card-bg, #0F172A)", borderRadius: 12, border: "1px solid #334155" }} onClick={e => e.stopPropagation()}>
        {/* MODAL TOP TOOLBAR */}
        <div className="no-print-header" style={{ background: "#1E293B", padding: "12px 18px", borderBottom: "1px solid #334155", color: "#fff", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span style={{ fontWeight: 800, fontSize: 14, color: isBossCashSheet ? "#34D399" : "#38BDF8", display: "flex", alignItems: "center", gap: 6 }}>
              <FileText size={18} /> {isBossCashSheet ? "Cash Sheet Print Preview (Management Format)" : "Cash & Bank Statement Print Preview"}
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 5, background: isBossCashSheet ? "#064E3B" : "#0F172A", padding: "4px 8px", borderRadius: 8, border: isBossCashSheet ? "1px solid #10B981" : "1px solid #334155" }}>
              <span style={{ fontSize: 11, color: "#94A3B8", fontWeight: 700 }}>Format:</span>
              <select
                value={sheetFormat}
                onChange={e => setSheetFormat(e.target.value)}
                style={{ background: "transparent", border: "none", color: "#FFF", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
              >
                <option value="cash_sheet" style={{ background: "#1E293B", color: "#FFFFFF" }}>💵 Cash Sheet (Boss Format)</option>
                <option value="bank_statement" style={{ background: "#1E293B", color: "#FFFFFF" }}>🏦 Bank Statement Format</option>
              </select>
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 5, background: "#0F172A", padding: "4px 8px", borderRadius: 8, border: "1px solid #334155" }}>
              <span style={{ fontSize: 11, color: "#94A3B8", fontWeight: 700 }}>Paper:</span>
              <select value={pageSize} onChange={e => setPageSize(e.target.value)} style={{ background: "transparent", border: "none", color: "#FFF", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                <option value="A4" style={{ background: "#1E293B", color: "#FFFFFF" }}>A4 (210 x 297 mm)</option>
                <option value="Letter" style={{ background: "#1E293B", color: "#FFFFFF" }}>Letter (8.5 x 11 in)</option>
                <option value="Legal" style={{ background: "#1E293B", color: "#FFFFFF" }}>Legal (8.5 x 14 in)</option>
              </select>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 5, background: "#0F172A", padding: "4px 8px", borderRadius: 8, border: "1px solid #334155" }}>
              <span style={{ fontSize: 11, color: "#94A3B8", fontWeight: 700 }}>Orient:</span>
              <select value={pageOrientation} onChange={e => setPageOrientation(e.target.value)} style={{ background: "transparent", border: "none", color: "#FFF", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                <option value="portrait" style={{ background: "#1E293B", color: "#FFFFFF" }}>Portrait 📄</option>
                <option value="landscape" style={{ background: "#1E293B", color: "#FFFFFF" }}>Landscape 📑</option>
              </select>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 5, background: "#0F172A", padding: "4px 8px", borderRadius: 8, border: "1px solid #334155" }}>
              <span style={{ fontSize: 11, color: "#94A3B8", fontWeight: 700 }}>Margin:</span>
              <select value={pageMargin} onChange={e => setPageMargin(e.target.value)} style={{ background: "transparent", border: "none", color: "#FFF", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                <option value="8mm" style={{ background: "#1E293B", color: "#FFFFFF" }}>Compact (8mm)</option>
                <option value="12mm" style={{ background: "#1E293B", color: "#FFFFFF" }}>Normal (12mm)</option>
                <option value="15mm" style={{ background: "#1E293B", color: "#FFFFFF" }}>Wide (15mm)</option>
                <option value="0mm" style={{ background: "#1E293B", color: "#FFFFFF" }}>Zero (0mm)</option>
              </select>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 5, background: "#0F172A", padding: "4px 8px", borderRadius: 8, border: "1px solid #334155" }}>
              <span style={{ fontSize: 11, color: "#94A3B8", fontWeight: 700 }}>Scale:</span>
              <select value={printScale} onChange={e => setPrintScale(e.target.value)} style={{ background: "transparent", border: "none", color: "#FFF", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                <option value="100%" style={{ background: "#1E293B", color: "#FFFFFF" }}>100%</option>
                <option value="95%" style={{ background: "#1E293B", color: "#FFFFFF" }}>95%</option>
                <option value="90%" style={{ background: "#1E293B", color: "#FFFFFF" }}>90%</option>
                <option value="85%" style={{ background: "#1E293B", color: "#FFFFFF" }}>85%</option>
              </select>
            </div>

            <button className="btn btn-primary" disabled={isExportingPdf} style={{ padding: "6px 12px", fontSize: 12, fontWeight: 700, background: "#0284C7", borderColor: "#0284C7", color: "#FFFFFF", opacity: isExportingPdf ? 0.7 : 1 }} onClick={handleExportPDF}>
              <Download size={13} /> {isExportingPdf ? "Generating..." : "PDF"}
            </button>
            <button className="btn" style={{ background: "#059669", color: "#FFFFFF", border: "none", padding: "6px 12px", fontSize: 12, fontWeight: 700 }} onClick={handleExportExcel}>
              <Download size={13} /> Excel
            </button>
            <button className="btn" style={{ background: "#334155", color: "#FFFFFF", border: "none", padding: "6px 14px", fontSize: 12, fontWeight: 700 }} onClick={() => window.print()}>
              <Printer size={13} /> Printout
            </button>
            <button className="btn" style={{ background: "var(--rose)", color: "#fff", border: "none", padding: "5px 9px" }} onClick={onClose}><X size={15} /></button>
          </div>
        </div>

        {/* PRINTABLE AREA CONTAINER */}
        <div className="print-wrapper" style={{ padding: "20px", display: "flex", justifyContent: "center", background: "#334155" }}>
          <div ref={printRef} className="print-area" style={{ background: "#ffffff", color: "#000000", width: "100%", maxWidth: "820px", minHeight: "272mm", padding: "18px 22px", fontFamily: "'Calibri', 'Inter', sans-serif", display: "flex", flexDirection: "column", justifyContent: "space-between", boxSizing: "border-box", boxShadow: "0 8px 24px rgba(0,0,0,0.25)", borderRadius: 2 }}>
            {isBossCashSheet ? (
              /* ==================== BOSS / MANAGEMENT CASH SHEET FORMAT ==================== */
              <div>
                {/* 1. CASH SHEET TOP HEADER (Logo + Title Left | Vault Cash Balances Table Right) */}
                <div style={{ display: "grid", gridTemplateColumns: "1.1fr 1fr", gap: 14, alignItems: "center", marginBottom: 14 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <img src="./logo.png" alt="AdPulse Logo" style={{ height: 74, maxHeight: 78, width: "auto", objectFit: "contain" }} onError={(e) => { e.target.style.display = "none"; }} />
                    <div style={{ flex: 1, textAlign: "center" }}>
                      <div style={{ fontSize: 15, fontWeight: 800, color: "#000000", lineHeight: 1.25 }}>
                        Adpulse IMC (Pvt.) Ltd
                      </div>
                      <div style={{ fontSize: 13.5, fontWeight: 800, color: "#000000", letterSpacing: "0.6px", marginTop: 4 }}>
                        CASH SHEET
                      </div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: "#000000", marginTop: 4 }}>
                        As of {formatAsOfDate(dateTo)}
                      </div>
                      {dateFrom && (
                        <div style={{ fontSize: 9, fontWeight: 600, color: "#334155", marginTop: 2 }}>
                          Period: {fmtDate(dateFrom)} to {dateTo ? fmtDate(dateTo) : "Present"}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* TOP-RIGHT INDIVIDUAL CASH VAULTS + TOTAL CASH TABLE */}
                  <div>
                    <table className="cash-sheet-summary-table" style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000000" }}>
                      <colgroup>
                        <col style={{ width: "62%" }} />
                        <col style={{ width: "38%" }} />
                      </colgroup>
                      <tbody>
                        {cashVaultsSummary.map((v, i) => (
                          <tr key={v.id || i}>
                            <td style={{ border: "1px solid #000000", textAlign: "center", fontWeight: 700, color: "#000000" }}>
                              {v.bankName}
                            </td>
                            <td style={{ border: "1px solid #000000", textAlign: "right", fontWeight: 700, color: v.balance < 0 ? "#A81C1C" : "#000000" }}>
                              {numFmt(v.balance)}
                            </td>
                          </tr>
                        ))}
                        <tr style={{ background: "#F1F5F9" }}>
                          <td style={{ border: "1.5px solid #000000", textAlign: "center", fontWeight: 800, fontSize: 11, color: "#000000" }}>
                            Total Cash
                          </td>
                          <td style={{ border: "1.5px solid #000000", textAlign: "right", fontWeight: 800, fontSize: 11.5, color: totalCashSummary < 0 ? "#A81C1C" : "#000000" }}>
                            {numFmt(totalCashSummary)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 2. CASH SHEET LEDGER TABLE (Clean Blue Header Matching Management Excel) */}
                <table data-main-ledger-table="true" className="cash-sheet-ledger-table" style={{ width: "100%", borderCollapse: "collapse", marginBottom: 10, fontSize: 9.2, border: "1px solid #000000", tableLayout: "fixed" }}>
                  <colgroup>
                    <col style={{ width: "6%" }} />
                    <col style={{ width: "10%" }} />
                    <col style={{ width: "28%" }} />
                    <col style={{ width: "14%" }} />
                    <col style={{ width: "12%" }} />
                    <col style={{ width: "10%" }} />
                    <col style={{ width: "10%" }} />
                    <col style={{ width: "10%" }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th style={{ border: "1px solid #000000", textAlign: "center" }}>Sr. No</th>
                      <th style={{ border: "1px solid #000000", textAlign: "center" }}>Date</th>
                      <th style={{ border: "1px solid #000000", textAlign: "left" }}>Description</th>
                      <th style={{ border: "1px solid #000000", textAlign: "center" }}>Office</th>
                      <th style={{ border: "1px solid #000000", textAlign: "center" }}>Ref / Vch #</th>
                      <th style={{ border: "1px solid #000000", textAlign: "right" }}>Paid</th>
                      <th style={{ border: "1px solid #000000", textAlign: "right" }}>Receive</th>
                      <th style={{ border: "1px solid #000000", textAlign: "right" }}>Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ border: "1px solid #000000", textAlign: "center", padding: 14, color: "#000000" }}>
                          No cash transactions recorded within this period.
                        </td>
                      </tr>
                    ) : (
                      rows.map((row, idx) => {
                        const isOp = isOpeningRowFlag(row);
                        return (
                          <tr key={row.key || idx} style={isOp ? { fontWeight: 700, background: "#F8FAFC" } : undefined}>
                            <td style={{ border: "1px solid #000000", padding: "4px 3px", textAlign: "center", fontWeight: 600 }}>
                              {idx + 1}
                            </td>
                            <td style={{ border: "1px solid #000000", padding: "4px 3px", textAlign: "center", fontWeight: isOp ? 700 : 500 }}>
                              {formatShortCashDate(row.date)}
                            </td>
                            <td style={{ border: "1px solid #000000", padding: "4px 5px", wordBreak: "break-word" }}>
                              <div style={{ fontWeight: isOp ? 700 : 600 }}>{row.description}</div>
                              {row.memo && row.memo !== row.description && (
                                <div style={{ fontSize: 7.8, color: "#334155", marginTop: 1, lineHeight: 1.2 }}>
                                  {row.memo}
                                </div>
                              )}
                            </td>
                            <td style={{ border: "1px solid #000000", padding: "4px 4px", textAlign: "center", fontWeight: 600 }}>
                              {row.bankName}
                            </td>
                            <td style={{ border: "1px solid #000000", padding: "4px 3px", textAlign: "center", fontWeight: 600, fontFamily: "monospace", fontSize: 8.2 }}>
                              {row.reference}
                            </td>
                            <td style={{ border: "1px solid #000000", padding: "4px 5px", textAlign: "right", fontWeight: !isOp && row.credit > 0 ? 700 : 400 }}>
                              {!isOp && row.credit > 0 ? numFmt(row.credit) : ""}
                            </td>
                            <td style={{ border: "1px solid #000000", padding: "4px 5px", textAlign: "right", fontWeight: !isOp && row.debit > 0 ? 700 : 400 }}>
                              {!isOp && row.debit > 0 ? numFmt(row.debit) : ""}
                            </td>
                            <td style={{ border: "1px solid #000000", padding: "4px 5px", textAlign: "right", fontWeight: 700 }}>
                              {numFmt(row.runningBalance)}
                            </td>
                          </tr>
                        );
                      })
                    )}

                    {/* TOTALS ROW */}
                    <tr style={{ background: "#EFF6FF" }}>
                      <td colSpan={5} style={{ border: "1px solid #000000", padding: "5px 6px", textAlign: "right", fontWeight: 800 }}>TOTAL</td>
                      <td style={{ border: "1px solid #000000", padding: "5px 5px", textAlign: "right", fontWeight: 800 }}>{numFmt(totalPayments)}</td>
                      <td style={{ border: "1px solid #000000", padding: "5px 5px", textAlign: "right", fontWeight: 800 }}>{numFmt(totalDeposits)}</td>
                      <td style={{ border: "1px solid #000000", padding: "5px 5px", textAlign: "right", fontWeight: 800 }}>{numFmt(closingBalance)}</td>
                    </tr>
                  </tbody>
                </table>

                {/* AMOUNT IN WORDS */}
                <div style={{ border: "1px solid #000000", padding: "6px 10px", marginBottom: 8, fontSize: 9.5, color: "#000000" }}>
                  <b>Total Cash in words:</b> <i>{amountInWords(closingBalance)}</i>
                </div>
              </div>
            ) : (
              /* ==================== OFFICIAL BANK / TREASURY STATEMENT FORMAT ==================== */
              <div>
                {/* 1. HEADER SECTION */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", marginBottom: 12, borderBottom: "1px solid #000000", paddingBottom: 8 }}>
                  <div style={{ display: "flex", alignItems: "center" }}>
                    <img src="./logo.png" alt="AdPulse Logo" style={{ height: 68, maxHeight: 72, width: "auto", objectFit: "contain" }} onError={(e) => { e.target.style.display = "none"; }} />
                  </div>

                  <div style={{ textAlign: "center", padding: "0 10px" }}>
                    <h2 style={{ fontSize: 14, fontWeight: 700, margin: 0, textTransform: "uppercase", letterSpacing: "0.4px", color: "#000000", textDecoration: "underline" }}>
                      {accountObj ? "BANK ACCOUNT STATEMENT" : "CASH & BANK ACCOUNT STATEMENT"}
                    </h2>
                    <div style={{ fontSize: 8.5, color: "#000000", marginTop: 3, fontWeight: 700 }}>
                      AdPulse IMC (Private) Ltd | SRB # S9940258-8 | NTN # 9940258-8
                    </div>
                  </div>

                  <div style={{ textAlign: "right", fontSize: 9.5, lineHeight: 1.4, color: "#000000" }}>
                    <div><b>DATE:</b> {fmtDate(new Date().toISOString().slice(0, 10))}</div>
                    <div><b>STATEMENT NO:</b> {stmtCode}</div>
                    <div><b>PERIOD:</b> {periodDisplay}</div>
                  </div>
                </div>

                {/* 2. ACCOUNT DETAILS STRIP */}
                <div style={{ border: "1px solid #000000", padding: "6px 10px", marginBottom: 10, display: "grid", gridTemplateColumns: "1.3fr 1.1fr 0.9fr", gap: 8, fontSize: 9.5, color: "#000000", lineHeight: 1.4 }}>
                  <div>
                    <div><b>ACCOUNT / VAULT:</b> <span style={{ fontWeight: 700 }}>{accountObj ? accountObj.bankName : accountLabel}</span></div>
                    <div>
                      <b>ACCOUNT TITLE:</b>{" "}
                      {accountObj
                        ? (accountObj.accountTitle || accountObj.bankName || "—")
                        : "Multiple Accounts (Consolidated)"}
                    </div>
                  </div>
                  <div>
                    <div><b>ACCOUNT NO:</b> {accountObj ? (accountObj.accountNumber || "N/A") : "Multiple / Consolidated"}</div>
                    <div><b>IBAN / BRANCH:</b> {accountObj ? `${accountObj.iban && accountObj.iban !== "N/A" ? accountObj.iban + " | " : ""}${accountObj.branch || "Karachi"}` : "Karachi Head Office & Branches"}</div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div><b>ACCOUNT TYPE:</b> {accountObj ? (accountObj.accountType || "Current Account") : "Treasury Ledger"}</div>
                    <div><b>CLOSING BALANCE:</b> <span style={{ fontWeight: 800 }}>{pkr(closingBalance)}</span></div>
                  </div>
                </div>

                {/* 3. SUMMARY METRIC BOXES */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, marginBottom: 10 }}>
                  <div style={{ border: "1px solid #000000", padding: "5px 8px", textAlign: "center" }}>
                    <div style={{ fontSize: 8, fontWeight: 700, textTransform: "uppercase", color: "#000000" }}>OPENING BALANCE (B/F)</div>
                    <div style={{ fontSize: 10.5, fontWeight: 700, color: "#000000", marginTop: 2 }}>{pkr(openingBalance)}</div>
                  </div>
                  <div style={{ border: "1px solid #000000", padding: "5px 8px", textAlign: "center" }}>
                    <div style={{ fontSize: 8, fontWeight: 700, textTransform: "uppercase", color: "#000000" }}>TOTAL DEPOSITS (IN +)</div>
                    <div style={{ fontSize: 10.5, fontWeight: 700, color: "#000000", marginTop: 2 }}>{pkr(totalDeposits)}</div>
                  </div>
                  <div style={{ border: "1px solid #000000", padding: "5px 8px", textAlign: "center" }}>
                    <div style={{ fontSize: 8, fontWeight: 700, textTransform: "uppercase", color: "#000000" }}>TOTAL PAYMENTS (OUT -)</div>
                    <div style={{ fontSize: 10.5, fontWeight: 700, color: "#000000", marginTop: 2 }}>{pkr(totalPayments)}</div>
                  </div>
                  <div style={{ border: "1.5px solid #000000", padding: "5px 8px", textAlign: "center", background: "#F8FAFC" }}>
                    <div style={{ fontSize: 8, fontWeight: 800, textTransform: "uppercase", color: "#000000" }}>CLOSING BALANCE</div>
                    <div style={{ fontSize: 11, fontWeight: 800, color: "#000000", marginTop: 2 }}>{pkr(closingBalance)}</div>
                  </div>
                </div>

                {/* 3B. INDIVIDUAL AVAILABLE BALANCES BREAKDOWN */}
                {Array.isArray(vaultBreakdown) && vaultBreakdown.length > 0 && (
                  <div style={{ border: "1px solid #000000", marginBottom: 10, padding: "6px 8px", background: "#F8FAFC" }}>
                    <div style={{ fontSize: 8.5, fontWeight: 800, textTransform: "uppercase", marginBottom: 5, letterSpacing: "0.3px", color: "#000000" }}>
                      INDIVIDUAL AVAILABLE BALANCES BREAKDOWN ({vaultBreakdown.length} VAULTS / ACCOUNTS)
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(vaultBreakdown.length, 4)}, 1fr)`, gap: 5 }}>
                      {vaultBreakdown.map((v, i) => (
                        <div key={v.id || i} style={{ border: "1px solid #000000", background: "#FFFFFF", padding: "4px 6px", textAlign: "center" }}>
                          <div style={{ fontSize: 7.5, fontWeight: 700, color: "#000000", textTransform: "uppercase", lineHeight: 1.2 }}>{v.bankName}</div>
                          <div style={{ fontSize: 9.5, fontWeight: 800, color: v.balance < 0 ? "#A81C1C" : "#000000", marginTop: 2 }}>{pkr(v.balance)}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 4. TRANSACTIONS TABLE */}
                <table data-main-ledger-table="true" className="bank-statement-ledger-table" style={{ width: "100%", borderCollapse: "collapse", marginBottom: 10, fontSize: 9, border: "1px solid #000000", tableLayout: "fixed" }}>
                  <colgroup>
                    <col style={{ width: "5%" }} />
                    <col style={{ width: "11%" }} />
                    <col style={{ width: "13%" }} />
                    <col style={{ width: "14%" }} />
                    <col style={{ width: "24%" }} />
                    <col style={{ width: "11%" }} />
                    <col style={{ width: "11%" }} />
                    <col style={{ width: "11%" }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th style={{ border: "1px solid #000000", padding: "5px 3px", textAlign: "center" }}>S.NO</th>
                      <th style={{ border: "1px solid #000000", padding: "5px 3px", textAlign: "center" }}>DATE</th>
                      <th style={{ border: "1px solid #000000", padding: "5px 3px", textAlign: "center" }}>REF / VCH #</th>
                      <th style={{ border: "1px solid #000000", padding: "5px 3px", textAlign: "center" }}>ACCOUNT / VAULT</th>
                      <th style={{ border: "1px solid #000000", padding: "5px 5px", textAlign: "left" }}>PARTICULARS / DESCRIPTION</th>
                      <th style={{ border: "1px solid #000000", padding: "4px 4px", textAlign: "right", lineHeight: 1.15 }}>DEPOSIT / IN<br />(PKR)</th>
                      <th style={{ border: "1px solid #000000", padding: "4px 4px", textAlign: "right", lineHeight: 1.15 }}>PAYMENT / OUT<br />(PKR)</th>
                      <th style={{ border: "1px solid #000000", padding: "4px 4px", textAlign: "right", lineHeight: 1.15 }}>BALANCE<br />(PKR)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ border: "1px solid #000000", textAlign: "center", padding: 14, color: "#000000" }}>
                          No cash or bank transactions recorded within this date range.
                        </td>
                      </tr>
                    ) : (
                      rows.map((row, idx) => {
                        const isOp = isOpeningRowFlag(row);
                        return (
                          <tr key={row.key || idx} style={isOp ? { fontWeight: 700, background: "#F8FAFC" } : undefined}>
                            <td style={{ border: "1px solid #000000", padding: "4px 3px", textAlign: "center", fontWeight: 600 }}>
                              {row.isBroughtForward ? "—" : idx + 1}
                            </td>
                            <td style={{ border: "1px solid #000000", padding: "4px 3px", textAlign: "center" }}>{fmtDate(row.date)}</td>
                            <td style={{ border: "1px solid #000000", padding: "4px 3px", textAlign: "center", fontWeight: 700, fontFamily: "monospace" }}>
                              {row.reference}
                            </td>
                            <td style={{ border: "1px solid #000000", padding: "4px 4px", textAlign: "center", fontWeight: 600 }}>
                              {row.bankName}
                            </td>
                            <td style={{ border: "1px solid #000000", padding: "4px 5px", wordBreak: "break-word" }}>
                              <div style={{ fontWeight: 700 }}>{row.description}</div>
                              {row.memo && row.memo !== row.description && (
                                <div style={{ fontSize: 7.5, color: "#000000", marginTop: 1, lineHeight: 1.2 }}>
                                  {row.memo}
                                </div>
                              )}
                            </td>
                            <td style={{ border: "1px solid #000000", padding: "4px 4px", textAlign: "right", fontWeight: !isOp && row.debit > 0 ? 700 : 400 }}>
                              {!isOp && row.debit > 0 ? pkr(row.debit) : "—"}
                            </td>
                            <td style={{ border: "1px solid #000000", padding: "4px 4px", textAlign: "right", fontWeight: !isOp && row.credit > 0 ? 700 : 400 }}>
                              {!isOp && row.credit > 0 ? pkr(row.credit) : "—"}
                            </td>
                            <td style={{ border: "1px solid #000000", padding: "4px 4px", textAlign: "right", fontWeight: 700 }}>
                              {pkr(row.runningBalance)}
                            </td>
                          </tr>
                        );
                      })
                    )}

                    {/* SUMMARY ROWS */}
                    <tr>
                      <td colSpan={5} style={{ border: "1px solid #000000", padding: "5px 6px", textAlign: "right", fontWeight: 700 }}>PERIOD TOTALS</td>
                      <td style={{ border: "1px solid #000000", padding: "5px 4px", textAlign: "right", fontWeight: 700 }}>{pkr(totalDeposits)}</td>
                      <td style={{ border: "1px solid #000000", padding: "5px 4px", textAlign: "right", fontWeight: 700 }}>{pkr(totalPayments)}</td>
                      <td style={{ border: "1px solid #000000", padding: "5px 4px", textAlign: "right", fontWeight: 700 }}>{pkr(closingBalance)}</td>
                    </tr>
                    <tr>
                      <td colSpan={7} style={{ border: "1px solid #000000", padding: "6px 6px", textAlign: "right", fontWeight: 700, fontSize: 10 }}>NET CLOSING ACCOUNT BALANCE</td>
                      <td style={{ border: "1px solid #000000", padding: "6px 4px", textAlign: "right", fontWeight: 800, fontSize: 10.5 }}>{pkr(closingBalance)}</td>
                    </tr>
                    {pdcProjection && pdcProjection.pendingCount > 0 && (
                      <>
                        <tr style={{ background: "#FFFBEB" }}>
                          <td colSpan={7} style={{ border: "1px solid #000000", padding: "5px 6px", textAlign: "right", fontWeight: 700, fontSize: 9 }}>
                            PENDING PDCs ({pdcProjection.pendingCount} Chq{pdcProjection.pendingCount > 1 ? "s" : ""}) — In-Hand (+): {pkr(pdcProjection.pendingRvTotal)} | Issued (-): {pkr(pdcProjection.pendingPvTotal)}
                          </td>
                          <td style={{ border: "1px solid #000000", padding: "5px 4px", textAlign: "right", fontWeight: 700, fontSize: 9.5 }}>
                            {((pdcProjection.pendingRvTotal || 0) - (pdcProjection.pendingPvTotal || 0)) >= 0 ? "+" : "-"} {pkr(Math.abs((pdcProjection.pendingRvTotal || 0) - (pdcProjection.pendingPvTotal || 0)))}
                          </td>
                        </tr>
                        <tr style={{ background: "#ECFDF5" }}>
                          <td colSpan={7} style={{ border: "1.5px solid #000000", padding: "6px 6px", textAlign: "right", fontWeight: 800, fontSize: 10 }}>
                            PROJECTED AVAILABLE BALANCE AFTER PENDING PDC CLEARANCE
                          </td>
                          <td style={{ border: "1.5px solid #000000", padding: "6px 4px", textAlign: "right", fontWeight: 900, fontSize: 10.5, color: pdcProjection.projectedBalance < 0 ? "#A81C1C" : "#065F46" }}>
                            {pkr(pdcProjection.projectedBalance)}
                          </td>
                        </tr>
                      </>
                    )}
                  </tbody>
                </table>

                {/* 5. AMOUNT IN WORDS & SPECIAL NOTES */}
                <div style={{ border: "1px solid #000000", padding: "6px 10px", marginBottom: 8, fontSize: 9.5, color: "#000000" }}>
                  <b>Amount in words:</b> <i>{amountInWords(closingBalance)}</i>
                </div>

                <div style={{ border: "1px solid #000000", padding: "6px 10px", fontSize: 9, lineHeight: 1.4, color: "#000000" }}>
                  <div style={{ fontWeight: 700, textDecoration: "underline", marginBottom: 2 }}>Special Notes &amp; Reconciliation Terms:</div>
                  <div>1. This is an official system-generated Cash &amp; Bank Sub-Ledger Statement of <b>AdPulse IMC (Private) Ltd</b>.</div>
                  <div>2. Uncleared Post-Dated Cheques (PDCs) are tracked separately in the PDC Register until bank encashment / clearance.</div>
                </div>
              </div>
            )}

            {/* BOTTOM PINNED: SIGNATURES & FOOTER BANNER */}
            <div className="print-signatures" style={{ marginTop: "auto", paddingTop: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 10, fontSize: 9.5, fontWeight: 700, color: "#000000" }}>
                <div style={{ textAlign: "center", width: 170 }}>
                  <div style={{ borderTop: "1px solid #000000", paddingTop: 4 }}>PREPARED BY</div>
                </div>
                <div style={{ textAlign: "center", width: 170 }}>
                  <div style={{ borderTop: "1px solid #000000", paddingTop: 4 }}>ACCOUNTS MANAGER</div>
                </div>
                <div style={{ textAlign: "center", width: 170 }}>
                  <div style={{ borderTop: "1px solid #000000", paddingTop: 4 }}>AUTHORIZED SIGNATORY</div>
                </div>
              </div>

              {/* FOOTER BANNER */}
              <div className="invoice-footer-banner" style={{ background: "#A81C1C", backgroundImage: "linear-gradient(90deg, #A81C1C 0%, #1D3B4E 100%)", color: "#FFFFFF", padding: "5px 12px", borderRadius: 4, display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 8.2, fontWeight: 600, boxSizing: "border-box" }}>
                <div>📞 +92 21 37526834</div>
                <div>✉️ communication@adpulse.pk | 🌐 www.adpulse.pk</div>
                <div>📍 Office # 213, 2nd Floor, Park Tower, Block 5 Clifton, Karachi.</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
}
