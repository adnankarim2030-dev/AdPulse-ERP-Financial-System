import React, { useState, useMemo, useRef, useEffect } from "react";
import { Search, X, ArrowRight } from "lucide-react";
import { cleanInvoiceNo } from "../App.jsx";

export default function GlobalSearchBar({
  clients = [],
  vendors = [],
  projects = [],
  invoices = [],
  govtInvoices = [],
  purchaseOrders = [],
  releaseOrders = [],
  expenses = [],
  vouchers = [],
  documents = [],
  onNavigate
}) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const searchResults = useMemo(() => {
    if (!query.trim() || query.length < 2) return [];
    const q = query.toLowerCase().trim();
    const results = [];

    const sortByName = (a, b) => (a.name || "").trim().localeCompare((b.name || "").trim(), undefined, { sensitivity: "base" });

    // Search Clients (A-Z)
    [...clients].sort(sortByName).forEach(c => {
      if ((c.name && c.name.toLowerCase().includes(q)) ||
          (c.companyName && c.companyName.toLowerCase().includes(q)) ||
          (c.clientCode && c.clientCode.toLowerCase().includes(q)) ||
          (c.phone && c.phone.includes(q)) ||
          (c.email && c.email.toLowerCase().includes(q)) ||
          (c.ntn && c.ntn.toLowerCase().includes(q))) {
        results.push({
          type: "Client",
          id: c.id,
          title: c.name,
          subtitle: `Client ID: ${c.clientCode || c.id} • ${c.companyName || c.phone || "Open Statement"}`,
          tab: "clients",
          raw: c
        });
      }
    });

    // Search Vendors (A-Z)
    [...vendors].sort(sortByName).forEach(v => {
      if ((v.name && v.name.toLowerCase().includes(q)) ||
          (v.companyName && v.companyName.toLowerCase().includes(q)) ||
          (v.vendorCode && v.vendorCode.toLowerCase().includes(q)) ||
          (v.phone && v.phone.includes(q)) ||
          (v.ntn && v.ntn.toLowerCase().includes(q))) {
        results.push({
          type: "Vendor",
          id: v.id,
          title: v.name,
          subtitle: `Vendor ID: ${v.vendorCode || v.id} • ${v.companyName || v.phone || "Open Statement"}`,
          tab: "vendors",
          raw: v
        });
      }
    });

    // Search Projects
    projects.forEach(p => {
      if ((p.name && p.name.toLowerCase().includes(q)) ||
          (p.projectCode && p.projectCode.toLowerCase().includes(q)) ||
          (p.client && p.client.toLowerCase().includes(q))) {
        results.push({
          type: "Project",
          id: p.id,
          title: p.name,
          subtitle: `Project Code: ${p.projectCode || p.id} • Client: ${p.client}`,
          tab: "projects",
          raw: p
        });
      }
    });

    // Search Invoices
    invoices.forEach(i => {
      const invNo = i.invoiceNo || i.id || "";
      if (invNo.toLowerCase().includes(q) ||
          (i.client && i.client.toLowerCase().includes(q)) ||
          (i.description && i.description.toLowerCase().includes(q))) {
        results.push({
          type: "Invoice",
          id: i.id,
          title: cleanInvoiceNo(invNo),
          subtitle: `Client: ${i.client || "—"} • Amount: PKR ${(Number(i.totalAmount || i.amount) || 0).toLocaleString()}`,
          tab: "invoices",
          raw: i
        });
      }
    });

    // Search Govt Invoices
    govtInvoices.forEach(g => {
      const invNo = g.invoiceNo || g.id || "";
      const roNo = g.roNumber || "";
      const dept = g.clientName || g.client || "";
      const caption = g.caption || "";
      const newsStr = Array.isArray(g.items) ? g.items.map(it => it.newspaper).join(" ") : "";
      if (invNo.toLowerCase().includes(q) ||
          roNo.toLowerCase().includes(q) ||
          dept.toLowerCase().includes(q) ||
          caption.toLowerCase().includes(q) ||
          newsStr.toLowerCase().includes(q)) {
        results.push({
          type: "Govt Invoice",
          id: g.id,
          title: `${invNo} (RO: ${roNo || "N/A"})`,
          subtitle: `${dept} • ${g.isSalesTaxInvoice !== false ? "Sales Tax Invoice" : "Invoice"} • PKR ${(Number(g.totalGross) || 0).toLocaleString()}`,
          tab: "govt-clients",
          raw: g
        });
      }
    });

    // Search Purchase Orders
    purchaseOrders.forEach(po => {
      const poNo = po.poNumber || po.id || "";
      if (poNo.toLowerCase().includes(q) ||
          (po.vendor && po.vendor.toLowerCase().includes(q)) ||
          (po.description && po.description.toLowerCase().includes(q))) {
        results.push({
          type: "PO",
          id: po.id,
          title: poNo,
          subtitle: `Vendor: ${po.vendor || "—"} • PKR ${(Number(po.amount) || 0).toLocaleString()}`,
          tab: "purchase-orders",
          raw: po
        });
      }
    });

    // Search Release Orders
    releaseOrders.forEach(ro => {
      const roNo = ro.roNumber || ro.id || "";
      if (roNo.toLowerCase().includes(q) ||
          (ro.vendor && ro.vendor.toLowerCase().includes(q)) ||
          (ro.client && ro.client.toLowerCase().includes(q)) ||
          (ro.description && ro.description.toLowerCase().includes(q))) {
        results.push({
          type: "RO",
          id: ro.id,
          title: roNo,
          subtitle: `${ro.client || "—"} → ${ro.vendor || "—"} • PKR ${(Number(ro.amount) || 0).toLocaleString()}`,
          tab: "release-orders",
          raw: ro
        });
      }
    });

    // Search Expenses
    expenses.forEach(e => {
      const expNo = e.expenseNo || e.refNo || e.id || "";
      if (expNo.toLowerCase().includes(q) ||
          (e.vendor && e.vendor.toLowerCase().includes(q)) ||
          (e.category && e.category.toLowerCase().includes(q)) ||
          (e.description && e.description.toLowerCase().includes(q))) {
        results.push({
          type: "Expense",
          id: e.id,
          title: expNo.startsWith("EXP-") ? expNo : `EXP-${expNo}`,
          subtitle: `Vendor: ${e.vendor || "—"} • ${e.category || "Expense"} • PKR ${(Number(e.amount) || 0).toLocaleString()}`,
          tab: "expenses",
          raw: e
        });
      }
    });

    // Search Vouchers
    vouchers.forEach(v => {
      const vNo = v.voucherNo || v.id || "";
      if (vNo.toLowerCase().includes(q) ||
          (v.party && v.party.toLowerCase().includes(q)) ||
          (v.description && v.description.toLowerCase().includes(q)) ||
          (v.instrumentNo && v.instrumentNo.toLowerCase().includes(q)) ||
          (v.chequeNo && v.chequeNo.toLowerCase().includes(q))) {
        results.push({
          type: "Voucher",
          id: v.id,
          title: vNo,
          subtitle: `Type: ${v.type} • Party: ${v.party || "—"} • PKR ${(Number(v.amount) || 0).toLocaleString()}`,
          tab: "vouchers",
          raw: v
        });
      }
    });

    return results.slice(0, 20);
  }, [query, clients, vendors, projects, invoices, govtInvoices, purchaseOrders, releaseOrders, expenses, vouchers]);

  const handleSelect = (item) => {
    setIsOpen(false);
    setQuery("");
    if (onNavigate) {
      onNavigate(item.tab, item.raw, item.type);
    }
  };

  return (
    <div ref={containerRef} style={{ position: "relative", width: 340 }}>
      <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
        <Search size={16} color="var(--ink-muted)" style={{ position: "absolute", left: 12 }} />
        <input
          type="text"
          className="form-input"
          style={{ paddingLeft: 36, paddingRight: query ? 32 : 12, borderRadius: 20, fontSize: 13, background: "var(--bg)", height: 36 }}
          placeholder="Global Search (Client, Vendor, Project, INV...)"
          value={query}
          onChange={e => { setQuery(e.target.value); setIsOpen(true); }}
          onFocus={() => setIsOpen(true)}
        />
        {query && (
          <button
            type="button"
            onClick={() => { setQuery(""); setIsOpen(false); }}
            style={{ position: "absolute", right: 10, background: "none", border: "none", cursor: "pointer", color: "var(--ink-muted)", padding: 2 }}
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* DROPDOWN RESULTS */}
      {isOpen && query.length >= 2 && (
        <div style={{
          position: "absolute", top: 42, left: 0, right: 0, background: "var(--card-bg, #FFFFFF)",
          borderRadius: 12, boxShadow: "0 10px 25px rgba(0,0,0,0.18)", border: "1px solid var(--rule)",
          zIndex: 2000, maxHeight: 400, overflowY: "auto"
        }}>
          {searchResults.length === 0 ? (
            <div style={{ padding: 16, textAlign: "center", color: "var(--ink-muted)", fontSize: 13 }}>
              No records matching &ldquo;{query}&rdquo;
            </div>
          ) : (
            <div>
              <div style={{ padding: "8px 12px", background: "var(--bg)", fontSize: 11, fontWeight: 700, color: "var(--ink-muted)", textTransform: "uppercase" }}>
                Search Results ({searchResults.length}) — Click to open directly
              </div>
              {searchResults.map((res, idx) => (
                <div
                  key={`${res.type}-${res.id || idx}`}
                  onClick={() => handleSelect(res)}
                  style={{
                    padding: "10px 14px", borderBottom: "1px solid var(--rule)", cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "space-between",
                    transition: "background 0.15s ease"
                  }}
                  className="clickable"
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                    <span style={{
                      padding: "3px 8px", borderRadius: 12, fontSize: 10, fontWeight: 800, textTransform: "uppercase", flexShrink: 0,
                      background: res.type === "Client" ? "rgba(2, 132, 199, 0.12)" :
                                  res.type === "Vendor" ? "rgba(217, 119, 6, 0.12)" :
                                  res.type === "Project" ? "rgba(124, 58, 237, 0.12)" :
                                  res.type === "PO" || res.type === "RO" ? "rgba(15, 118, 110, 0.12)" : "rgba(5, 150, 105, 0.12)",
                      color: res.type === "Client" ? "#0284C7" :
                             res.type === "Vendor" ? "#D97706" :
                             res.type === "Project" ? "#7C3AED" :
                             res.type === "PO" || res.type === "RO" ? "#0F766E" : "#059669"
                    }}>
                      {res.type}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{res.title}</div>
                      <div style={{ fontSize: 11, color: "var(--ink-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{res.subtitle}</div>
                    </div>
                  </div>
                  <ArrowRight size={14} color="var(--ink-muted)" style={{ flexShrink: 0 }} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
