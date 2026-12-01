// Unified, Multi-Page Safe PDF Exporter for all AdPulse ERP Print Previews
// Eliminates horizontal cropping, offscreen scroll offsets, screen zoom drift,
// and mid-row page slicing across Cash Sheets, Bank/Client/Vendor/Project Statements,
// Tax Invoices, Purchase Orders, Release Orders, Vouchers, and Govt Invoices.

const HTML2PDF_CDN = "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js";

let html2pdfLoadPromise = null;

function ensureHtml2PdfLoaded() {
  if (typeof window === "undefined") return Promise.reject(new Error("No window"));
  if (window.html2pdf) return Promise.resolve(window.html2pdf);
  if (html2pdfLoadPromise) return html2pdfLoadPromise;

  html2pdfLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${HTML2PDF_CDN}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve(window.html2pdf));
      existing.addEventListener("error", () => reject(new Error("Failed to load html2pdf")));
      return;
    }
    const script = document.createElement("script");
    script.src = HTML2PDF_CDN;
    script.async = true;
    script.onload = () => {
      if (window.html2pdf) resolve(window.html2pdf);
      else reject(new Error("html2pdf not exposed"));
    };
    script.onerror = () => {
      html2pdfLoadPromise = null;
      reject(new Error("Failed to load html2pdf CDN"));
    };
    document.head.appendChild(script);
  });

  return html2pdfLoadPromise;
}

function getPaperDimsMm(pageSize, pageOrientation) {
  const dims = {
    A4: [210, 297],
    Letter: [215.9, 279.4],
    Legal: [215.9, 355.6],
  };
  const key = Object.keys(dims).find(k => k.toLowerCase() === String(pageSize || "A4").toLowerCase()) || "A4";
  const [rawW, rawH] = dims[key];
  const isLandscape = String(pageOrientation || "portrait").toLowerCase() === "landscape";
  return {
    formatName: key.toLowerCase(),
    orientation: isLandscape ? "landscape" : "portrait",
    pageW: isLandscape ? rawH : rawW,
    pageH: isLandscape ? rawW : rawH,
  };
}

function collectScopedPrintStyles(sourceEl) {
  // Collect <style> tags inside the closest modal backdrop / portal so exact table & header styles carry over
  const backdrop = sourceEl.closest(".statement-print-portal") || sourceEl.closest(".modal-backdrop");
  let css = "";
  if (backdrop) {
    backdrop.querySelectorAll("style").forEach(st => {
      // Strip @media print blocks and @page blocks so screen/PDF capture uses crisp layout rules
      const raw = st.textContent || "";
      const withoutMediaPrint = raw.replace(/@media\s+print\s*\{[\s\S]*\}\s*$/i, "");
      css += "\n" + withoutMediaPrint;
    });
  }
  return css;
}

function resolveCloneImages(el) {
  // Ensure relative image paths (e.g. ./logo.png) resolve cleanly to absolute URLs
  el.querySelectorAll("img").forEach(img => {
    const srcAttr = img.getAttribute("src");
    if (srcAttr && !srcAttr.startsWith("data:") && !srcAttr.startsWith("http")) {
      try {
        img.src = new URL(srcAttr, window.location.href).href;
      } catch {
        // leave as-is
      }
    }
  });
}

function getOuterHeight(el) {
  if (!el) return 0;
  const st = window.getComputedStyle(el);
  const mt = parseFloat(st.marginTop) || 0;
  const mb = parseFloat(st.marginBottom) || 0;
  return Math.ceil(el.getBoundingClientRect().height + mt + mb);
}

/**
 * Exports a `.print-area` DOM element to a clean, full-width, multi-page PDF.
 * Automatically paginates long ledger tables with repeating headers and zero mid-row cuts.
 */
export async function exportElementToPDF({
  element,
  filename = "AdPulse_Document.pdf",
  pageSize = "A4",
  pageOrientation = "portrait",
  marginMm = 6,
  continuationTitle = "AdPulse IMC (Private) Ltd",
  extraCss = "",
  onStart,
  onEnd,
}) {
  if (!element) return;
  if (onStart) onStart();

  let measureHost = null;

  try {
    const html2pdfLib = await ensureHtml2PdfLoaded();
    const { formatName, orientation, pageW, pageH } = getPaperDimsMm(pageSize, pageOrientation);
    const usableW = pageW - marginMm * 2;
    const usableH = pageH - marginMm * 2;

    // Exact 96 DPI width matching html2pdf's internal container so 0px ever clips horizontally
    const containerWidthPx = Math.floor((usableW * 96) / 25.4);
    const pageHeightPx = Math.floor((usableH * 96) / 25.4);
    const maxChunkHeightPx = pageHeightPx - 28; // Comfortable safety margin so no chunk spills onto a blank page

    const scopedCss = collectScopedPrintStyles(element);

    // Base CSS applied inside each PDF chunk (also scoped under .statement-print-portal .print-area)
    const unifiedCss = `
      ${scopedCss}
      ${extraCss}
      .pdf-chunk-shell {
        width: ${containerWidthPx}px !important;
        max-width: ${containerWidthPx}px !important;
        background: #ffffff !important;
        color: #000000 !important;
        font-family: 'Calibri', 'Inter', sans-serif !important;
        box-sizing: border-box !important;
        padding: 10px 12px !important;
        margin: 0 !important;
        zoom: 1 !important;
        transform: none !important;
        display: block !important;
        overflow: visible !important;
      }
      .pdf-chunk-shell .print-area {
        width: 100% !important;
        max-width: 100% !important;
        min-height: auto !important;
        height: auto !important;
        padding: 0 !important;
        margin: 0 !important;
        box-shadow: none !important;
        border: none !important;
        border-radius: 0 !important;
        display: block !important;
        zoom: 1 !important;
        transform: none !important;
        background: #ffffff !important;
      }
      .pdf-chunk-shell table {
        width: 100% !important;
        max-width: 100% !important;
        table-layout: fixed !important;
        border-collapse: collapse !important;
      }
      .pdf-chunk-shell .print-signatures {
        margin-top: 16px !important;
        padding-top: 12px !important;
      }
      .pdf-chunk-shell .invoice-footer-banner {
        margin-top: 10px !important;
      }
    `;

    // STEP 1: Measure exact heights at exact PDF width (`containerWidthPx`) in a temporary invisible layer at (0,0)
    measureHost = document.createElement("div");
    measureHost.className = "statement-print-portal";
    measureHost.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: ${containerWidthPx}px;
      visibility: hidden;
      pointer-events: none;
      z-index: -99999;
      background: #ffffff;
      zoom: 1;
    `;
    const measureStyle = document.createElement("style");
    measureStyle.textContent = unifiedCss;
    measureHost.appendChild(measureStyle);

    const measureShell = document.createElement("div");
    measureShell.className = "pdf-chunk-shell";
    const measureClone = element.cloneNode(true);
    measureClone.style.width = "100%";
    measureClone.style.maxWidth = "100%";
    measureClone.style.minHeight = "auto";
    measureClone.style.height = "auto";
    measureClone.style.padding = "0";
    measureClone.style.display = "block";
    measureClone.style.boxShadow = "none";
    resolveCloneImages(measureClone);
    measureShell.appendChild(measureClone);
    measureHost.appendChild(measureShell);
    document.body.appendChild(measureHost);

    // Force layout flush so getBoundingClientRect() reflects exact wrapped row heights at containerWidthPx
    const totalMeasuredHeight = Math.ceil(measureShell.getBoundingClientRect().height);

    // Find main ledger table (either explicitly marked or the largest multi-row table inside first section)
    let ledgerTable = measureClone.querySelector('table[data-main-ledger-table="true"]');
    if (!ledgerTable && totalMeasuredHeight > maxChunkHeightPx) {
      const candidateTables = Array.from(measureClone.querySelectorAll("table")).filter(
        t => !t.classList.contains("cash-sheet-summary-table") && t.querySelectorAll("tbody > tr").length >= 4
      );
      if (candidateTables.length > 0) {
        ledgerTable = candidateTables.sort(
          (a, b) => b.querySelectorAll("tbody > tr").length - a.querySelectorAll("tbody > tr").length
        )[0];
      }
    }

    const pageChunks = [];

    const makeDetachedChunk = (innerBuilder) => {
      const chunkPortal = document.createElement("div");
      chunkPortal.className = "statement-print-portal";
      chunkPortal.style.cssText = `width: ${containerWidthPx}px; background: #ffffff; color: #000000; margin: 0; padding: 0; box-sizing: border-box; zoom: 1;`;
      const st = document.createElement("style");
      st.textContent = unifiedCss;
      chunkPortal.appendChild(st);

      const shell = document.createElement("div");
      shell.className = "pdf-chunk-shell";
      const area = document.createElement("div");
      area.className = "print-area";
      innerBuilder(area);
      resolveCloneImages(area);
      shell.appendChild(area);
      chunkPortal.appendChild(shell);
      return chunkPortal;
    };

    if (totalMeasuredHeight <= maxChunkHeightPx || !ledgerTable) {
      // Single-page (or compact) document: render as 1 crisp full-width page!
      // If slightly taller than 1 page (within 14%) and has no splittable ledger table, scale gently so nothing cuts off
      let fitScale = 1;
      if (totalMeasuredHeight > maxChunkHeightPx && totalMeasuredHeight <= maxChunkHeightPx * 1.15) {
        fitScale = Math.floor((maxChunkHeightPx / totalMeasuredHeight) * 100) / 100;
      }

      const chunk = makeDetachedChunk((area) => {
        const clonedInner = measureClone.cloneNode(true);
        clonedInner.style.padding = "0";
        clonedInner.style.minHeight = "auto";
        clonedInner.style.height = "auto";
        clonedInner.style.display = "block";
        if (fitScale < 1) {
          clonedInner.style.zoom = String(fitScale);
        }
        while (clonedInner.firstChild) {
          area.appendChild(clonedInner.firstChild);
        }
      });
      pageChunks.push(chunk);
    } else {
      // Multi-page document with ledger table: cleanly split rows across pages with repeating <thead>!
      const tableParent = ledgerTable.parentElement;
      const signaturesEl = measureClone.querySelector(".print-signatures");

      // Collect elements before and after the table inside tableParent
      const siblings = Array.from(tableParent.children);
      const tableIdx = siblings.indexOf(ledgerTable);
      const beforeTableNodes = siblings.slice(0, tableIdx);
      const afterTableNodes = siblings.slice(tableIdx + 1).filter(n => n !== signaturesEl);

      // Also capture any extra sibling sections in measureClone before/after tableParent (if tableParent !== measureClone)
      const extraBeforeRoot = [];
      const extraAfterRoot = [];
      if (tableParent !== measureClone) {
        const rootChildren = Array.from(measureClone.children);
        const parentIdx = rootChildren.indexOf(tableParent);
        rootChildren.slice(0, parentIdx).forEach(n => {
          if (n !== signaturesEl) extraBeforeRoot.push(n);
        });
        rootChildren.slice(parentIdx + 1).forEach(n => {
          if (n !== signaturesEl) extraAfterRoot.push(n);
        });
      }

      const allBeforeNodes = [...extraBeforeRoot, ...beforeTableNodes];
      const allAfterNodes = [...afterTableNodes, ...extraAfterRoot];

      const theadEl = ledgerTable.querySelector("thead");
      const colgroupEl = ledgerTable.querySelector("colgroup");
      const tbodyRows = Array.from(ledgerTable.querySelectorAll("tbody > tr"));

      const chunkPadY = 22; // 10px top + 10px bottom + border
      const contHeaderH = 26;
      const headerHeightPx = allBeforeNodes.reduce((s, el) => s + getOuterHeight(el), 0);
      const theadHeightPx = theadEl ? Math.ceil(theadEl.getBoundingClientRect().height) : 28;
      const afterHeightPx =
        allAfterNodes.reduce((s, el) => s + getOuterHeight(el), 0) +
        (signaturesEl ? getOuterHeight(signaturesEl) + 18 : 0);

      const rowPages = [];
      let currentRows = [];
      let usedHeight = chunkPadY + headerHeightPx + theadHeightPx + 14;

      tbodyRows.forEach((tr) => {
        const rowH = Math.ceil(tr.getBoundingClientRect().height) || 24;
        if (currentRows.length > 0 && usedHeight + rowH > maxChunkHeightPx) {
          rowPages.push({ rows: currentRows, usedHeight });
          currentRows = [tr];
          usedHeight = chunkPadY + contHeaderH + theadHeightPx + 14 + rowH;
        } else {
          currentRows.push(tr);
          usedHeight += rowH;
        }
      });

      if (currentRows.length > 0 || rowPages.length === 0) {
        rowPages.push({ rows: currentRows, usedHeight });
      }

      const lastPage = rowPages[rowPages.length - 1];
      const footerFitsOnLastPage = lastPage.usedHeight + afterHeightPx <= maxChunkHeightPx;
      const totalPages = footerFitsOnLastPage ? rowPages.length : rowPages.length + 1;

      rowPages.forEach((pageObj, pIdx) => {
        const isFinalChunk = pIdx === rowPages.length - 1 && footerFitsOnLastPage;
        const chunk = makeDetachedChunk((area) => {
          if (pIdx === 0) {
            allBeforeNodes.forEach(node => area.appendChild(node.cloneNode(true)));
          } else {
            const contBar = document.createElement("div");
            contBar.style.cssText =
              "display:flex; justify-content:space-between; align-items:center; font-size:9.5px; font-weight:700; color:#334155; margin-bottom:6px; padding-bottom:3px; border-bottom:1px solid #CBD5E1;";
            contBar.innerHTML = `<span>${continuationTitle}</span><span>Page ${pIdx + 1} of ${totalPages}</span>`;
            area.appendChild(contBar);
          }

          const pageTable = document.createElement("table");
          pageTable.className = ledgerTable.className;
          pageTable.setAttribute("style", ledgerTable.getAttribute("style") || "");
          if (colgroupEl) pageTable.appendChild(colgroupEl.cloneNode(true));
          if (theadEl) pageTable.appendChild(theadEl.cloneNode(true));
          const pageTbody = document.createElement("tbody");
          pageObj.rows.forEach(tr => pageTbody.appendChild(tr.cloneNode(true)));
          pageTable.appendChild(pageTbody);
          area.appendChild(pageTable);

          if (isFinalChunk) {
            allAfterNodes.forEach(node => area.appendChild(node.cloneNode(true)));
            if (signaturesEl) area.appendChild(signaturesEl.cloneNode(true));
          }
        });
        pageChunks.push(chunk);
      });

      if (!footerFitsOnLastPage) {
        const footerChunk = makeDetachedChunk((area) => {
          const contBar = document.createElement("div");
          contBar.style.cssText =
            "display:flex; justify-content:space-between; align-items:center; font-size:9.5px; font-weight:700; color:#334155; margin-bottom:10px; padding-bottom:3px; border-bottom:1px solid #CBD5E1;";
          contBar.innerHTML = `<span>${continuationTitle}</span><span>Page ${totalPages} of ${totalPages}</span>`;
          area.appendChild(contBar);
          allAfterNodes.forEach(node => area.appendChild(node.cloneNode(true)));
          if (signaturesEl) area.appendChild(signaturesEl.cloneNode(true));
        });
        pageChunks.push(footerChunk);
      }
    }

    // Remove measurement DOM completely BEFORE calling html2pdf so viewport stays spotless
    if (measureHost && measureHost.parentNode) {
      measureHost.parentNode.removeChild(measureHost);
      measureHost = null;
    }

    // STEP 2: Render each detached page chunk cleanly to canvas and place into a crisp multi-page jsPDF!
    // Each chunk is detached (NOT mounted at -100000px!), so html2pdf mounts it at (0,0) with exact width = containerWidthPx!
    const baseOpt = {
      margin: 0,
      filename,
      image: { type: "jpeg", quality: 0.98 },
      html2canvas: {
        scale: 2,
        useCORS: true,
        scrollX: 0,
        scrollY: 0,
        x: 0,
        y: 0,
        width: containerWidthPx,
        windowWidth: containerWidthPx,
        backgroundColor: "#ffffff",
        logging: false,
      },
      jsPDF: {
        unit: "mm",
        format: formatName,
        orientation,
      },
      pagebreak: { mode: [] },
    };

    const cleanupOverlays = () => {
      document.querySelectorAll(".html2pdf__overlay").forEach(el => el.remove());
    };

    // Obtain a clean, blank jsPDF instance matching the selected paper size & orientation
    const seedDiv = document.createElement("div");
    seedDiv.style.cssText = "width:10px;height:10px;background:#ffffff;";
    const pdf = await html2pdfLib().set(baseOpt).from(seedDiv).toPdf().get("pdf");
    cleanupOverlays();

    for (let i = 0; i < pageChunks.length; i++) {
      const canvas = await html2pdfLib().set(baseOpt).from(pageChunks[i]).toCanvas().get("canvas");
      cleanupOverlays();

      const imgData = canvas.toDataURL("image/jpeg", 0.98);
      let drawW = usableW;
      let drawH = (canvas.height * drawW) / canvas.width;
      // Strict safety clamp: if a page is slightly taller than usableH, scale proportionally to avoid any cut-off
      if (drawH > usableH) {
        const shrink = usableH / drawH;
        drawH = usableH;
        drawW = drawW * shrink;
      }
      const offsetX = marginMm + (usableW - drawW) / 2;

      if (i > 0) {
        pdf.addPage();
      }
      pdf.addImage(imgData, "JPEG", offsetX, marginMm, drawW, drawH);
    }

    pdf.save(filename);
  } catch (err) {
    console.error("PDF Export failed, falling back to browser print:", err);
    window.print();
  } finally {
    document.querySelectorAll(".html2pdf__overlay").forEach(el => el.remove());
    if (measureHost && measureHost.parentNode) {
      measureHost.parentNode.removeChild(measureHost);
    }
    if (onEnd) onEnd();
  }
}
