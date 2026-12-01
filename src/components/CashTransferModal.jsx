import React, { useState, useMemo } from "react";
import { ArrowLeftRight, X, Wallet, AlertTriangle } from "lucide-react";

export default function CashTransferModal({
  bankAccounts = [],
  journal = [],
  vouchers = [],
  defaultFromId = "",
  defaultVoucherNo = "",
  defaultDate = "",
  onSubmit,
  onClose
}) {
  const pkr = (val) =>
    "PKR " +
    (Number(val) || 0).toLocaleString("en-PK", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    });

  // Compute live available balance per account/vault (same logic as Cash & Bank tab)
  const accountsWithBalances = useMemo(() => {
    const defaultRealBankId =
      bankAccounts.find(x => x.accountType !== "Petty Cash" && !x.id.startsWith("bank-cash"))?.id ||
      bankAccounts[0]?.id;

    return bankAccounts.map(b => {
      const isCashVault = b.accountType === "Petty Cash" || b.id.startsWith("bank-cash");
      let netMovement = 0;
      journal.forEach(entry => {
        entry.lines?.forEach(l => {
          if (l.account !== "cash" && l.account !== "bank") return;
          const effectiveType =
            l.account === "cash" ||
            entry.reference?.startsWith("CPV-") ||
            entry.reference?.startsWith("CRV-")
              ? "cash"
              : "bank";
          if (isCashVault) {
            const resolvedCashId =
              l.bankAccountId &&
              (l.bankAccountId.startsWith("bank-cash") ||
                bankAccounts.find(x => x.id === l.bankAccountId)?.accountType === "Petty Cash")
                ? l.bankAccountId
                : "bank-cash-park-tower";
            if (effectiveType === "cash" && resolvedCashId === b.id) {
              netMovement += (Number(l.debit) || 0) - (Number(l.credit) || 0);
            }
          } else {
            const resolvedBankId =
              l.bankAccountId &&
              !l.bankAccountId.startsWith("bank-cash") &&
              bankAccounts.find(x => x.id === l.bankAccountId)?.accountType !== "Petty Cash"
                ? l.bankAccountId
                : defaultRealBankId;
            if (effectiveType === "bank" && resolvedBankId === b.id) {
              netMovement += (Number(l.debit) || 0) - (Number(l.credit) || 0);
            }
          }
        });
      });

      const hasOpeningInJournal = journal.some(entry =>
        entry.lines?.some(l => {
          if (l.account !== "cash" && l.account !== "bank") return false;
          const effectiveType =
            l.account === "cash" ||
            entry.reference?.startsWith("CPV-") ||
            entry.reference?.startsWith("CRV-")
              ? "cash"
              : "bank";
          if (isCashVault) {
            const resolvedCashId =
              l.bankAccountId &&
              (l.bankAccountId.startsWith("bank-cash") ||
                bankAccounts.find(x => x.id === l.bankAccountId)?.accountType === "Petty Cash")
                ? l.bankAccountId
                : "bank-cash-park-tower";
            return (
              effectiveType === "cash" &&
              resolvedCashId === b.id &&
              (entry.reference === "OB-000" ||
                entry.reference === `OB-${b.id.toUpperCase()}` ||
                entry.description?.includes("Opening Balance"))
            );
          } else {
            const resolvedBankId =
              l.bankAccountId &&
              !l.bankAccountId.startsWith("bank-cash") &&
              bankAccounts.find(x => x.id === l.bankAccountId)?.accountType !== "Petty Cash"
                ? l.bankAccountId
                : defaultRealBankId;
            return (
              effectiveType === "bank" &&
              resolvedBankId === b.id &&
              (entry.reference === "OB-000" ||
                entry.reference === `OB-${b.id.toUpperCase()}` ||
                entry.description?.includes("Opening Balance"))
            );
          }
        })
      );

      const baseOpening = hasOpeningInJournal ? 0 : Number(b.openingBalance) || 0;
      return {
        ...b,
        isCashVault,
        liveBalance: baseOpening + netMovement
      };
    });
  }, [bankAccounts, journal]);

  const cashVaults = useMemo(
    () => accountsWithBalances.filter(b => b.isCashVault),
    [accountsWithBalances]
  );
  const bankOnlyAccounts = useMemo(
    () => accountsWithBalances.filter(b => !b.isCashVault),
    [accountsWithBalances]
  );

  // Default to Cash-to-Cash mode (focused on Petty Cash Vaults like Gulshan -> Park Tower / GFS)
  const [transferScope, setTransferScope] = useState(cashVaults.length >= 2 ? "cash_only" : "all");
  const selectableAccounts = transferScope === "cash_only" && cashVaults.length >= 2
    ? cashVaults
    : accountsWithBalances;

  const initialSource =
    defaultFromId && selectableAccounts.some(a => a.id === defaultFromId)
      ? defaultFromId
      : selectableAccounts[0]?.id || "";
  const initialTarget =
    selectableAccounts.find(a => a.id !== initialSource)?.id || selectableAccounts[0]?.id || "";

  const [date, setDate] = useState(defaultDate || new Date().toISOString().slice(0, 10));
  const [voucherNo, setVoucherNo] = useState(defaultVoucherNo || `CTV-${String(new Date().getFullYear()).slice(-2)}-${String(vouchers.filter(v => v.type === "CTV").length + 1).padStart(3, "0")}`);
  const [sourceBankId, setSourceBankId] = useState(initialSource);
  const [targetBankId, setTargetBankId] = useState(initialTarget);
  const [amount, setAmount] = useState("");
  const [remarks, setRemarks] = useState("");

  const sourceObj = accountsWithBalances.find(a => a.id === sourceBankId) || null;
  const targetObj = accountsWithBalances.find(a => a.id === targetBankId) || null;

  const numAmount = Math.max(0, Number(amount) || 0);
  const sourceAfter = (sourceObj?.liveBalance || 0) - numAmount;
  const targetAfter = (targetObj?.liveBalance || 0) + numAmount;
  const exceedsSource = numAmount > 0 && sourceObj && numAmount > sourceObj.liveBalance;
  const sameAccount = Boolean(sourceBankId && targetBankId && sourceBankId === targetBankId);

  const handleScopeChange = (newScope) => {
    setTransferScope(newScope);
    const list = newScope === "cash_only" && cashVaults.length >= 2 ? cashVaults : accountsWithBalances;
    if (!list.some(a => a.id === sourceBankId)) {
      const nextSrc = list[0]?.id || "";
      setSourceBankId(nextSrc);
      if (!list.some(a => a.id === targetBankId && a.id !== nextSrc)) {
        setTargetBankId(list.find(a => a.id !== nextSrc)?.id || "");
      }
    } else if (!list.some(a => a.id === targetBankId)) {
      setTargetBankId(list.find(a => a.id !== sourceBankId)?.id || "");
    }
  };

  const handleSwap = () => {
    const prevSrc = sourceBankId;
    setSourceBankId(targetBankId);
    setTargetBankId(prevSrc);
  };

  const autoDescription = sourceObj && targetObj
    ? `Cash Transfer: ${sourceObj.bankName} → ${targetObj.bankName}${remarks.trim() ? ` (${remarks.trim()})` : ""}`
    : remarks.trim() || "Internal Cash Transfer";

  const canSubmit = Boolean(sourceObj && targetObj && !sameAccount && numAmount > 0 && date);

  const handleConfirm = (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    onSubmit({
      voucherNo: voucherNo.trim() || `CTV-${Date.now().toString().slice(-4)}`,
      date,
      party: `${sourceObj.bankName} → ${targetObj.bankName}`,
      description: autoDescription,
      amount: numAmount,
      sourceBankId: sourceObj.id,
      targetBankId: targetObj.id,
      sourceBankName: sourceObj.bankName,
      targetBankName: targetObj.bankName
    });
  };

  const renderOptions = () => {
    if (transferScope === "cash_only" && cashVaults.length >= 2) {
      return cashVaults.map(v => (
        <option key={v.id} value={v.id}>
          💵 {v.bankName} — Available: {pkr(v.liveBalance)}
        </option>
      ));
    }
    return (
      <>
        {cashVaults.length > 0 && (
          <optgroup label="💵 Petty Cash Vaults">
            {cashVaults.map(v => (
              <option key={v.id} value={v.id}>
                💵 {v.bankName} — Available: {pkr(v.liveBalance)}
              </option>
            ))}
          </optgroup>
        )}
        {bankOnlyAccounts.length > 0 && (
          <optgroup label="🏦 Bank Accounts">
            {bankOnlyAccounts.map(b => (
              <option key={b.id} value={b.id}>
                🏦 {b.bankName} {b.accountNumber ? `(${b.accountNumber})` : ""} — Available: {pkr(b.liveBalance)}
              </option>
            ))}
          </optgroup>
        )}
      </>
    );
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        style={{ width: 640, maxWidth: "96vw", maxHeight: "92vh", overflowY: "auto" }}
        onClick={e => e.stopPropagation()}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 10,
            marginBottom: 14,
            paddingBottom: 12,
            borderBottom: "1px solid var(--rule)"
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 18, fontWeight: 800, color: "var(--ink)" }}>
              <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 32, height: 32, borderRadius: 8, background: "rgba(15, 118, 110, 0.14)", color: "#0F766E" }}>
                <ArrowLeftRight size={18} />
              </span>
              <span>Transfer Cash (Dual-Entry Vault Transfer)</span>
            </div>
            <div style={{ fontSize: 12.5, color: "var(--ink-muted)", marginTop: 4 }}>
              Transfer cash between vaults (e.g. Gulshan → Park Tower / GFS) — automatically posts minus on source &amp; plus on destination on the selected date.
            </div>
          </div>
          <button type="button" className="btn" style={{ padding: "5px 8px" }} onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Scope Selector Pills */}
        {cashVaults.length >= 2 && (
          <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
            <button
              type="button"
              className="btn"
              onClick={() => handleScopeChange("cash_only")}
              style={{
                flex: 1,
                fontWeight: 700,
                fontSize: 12.5,
                background: transferScope === "cash_only" ? "#0F766E" : "var(--bg)",
                color: transferScope === "cash_only" ? "#FFFFFF" : "var(--ink)",
                borderColor: transferScope === "cash_only" ? "#0F766E" : "var(--rule)"
              }}
            >
              💵 Cash Vault ↔ Cash Vault
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => handleScopeChange("all")}
              style={{
                flex: 1,
                fontWeight: 700,
                fontSize: 12.5,
                background: transferScope === "all" ? "#0284C7" : "var(--bg)",
                color: transferScope === "all" ? "#FFFFFF" : "var(--ink)",
                borderColor: transferScope === "all" ? "#0284C7" : "var(--rule)"
              }}
            >
              🏦 All Cash &amp; Bank Accounts
            </button>
          </div>
        )}

        <form onSubmit={handleConfirm}>
          {/* Date & Voucher Ref */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
            <div className="field" style={{ margin: 0 }}>
              <label>Transfer Date *</label>
              <input
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                required
              />
            </div>
            <div className="field" style={{ margin: 0 }}>
              <label>Voucher / Ref #</label>
              <input
                type="text"
                value={voucherNo}
                onChange={e => setVoucherNo(e.target.value)}
                placeholder="CTV-26-001"
                className="mono"
                style={{ fontWeight: 700 }}
              />
            </div>
          </div>

          {/* From Vault -> Swap -> To Vault */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", gap: 10, alignItems: "end", marginBottom: 12 }}>
            <div className="field" style={{ margin: 0 }}>
              <label style={{ color: "#DC2626", fontWeight: 700 }}>From Vault (Cash Out / −) *</label>
              <select
                value={sourceBankId}
                onChange={e => setSourceBankId(e.target.value)}
                style={{ borderColor: "rgba(220, 38, 38, 0.45)", fontWeight: 600 }}
              >
                {renderOptions()}
              </select>
            </div>

            <button
              type="button"
              className="btn"
              onClick={handleSwap}
              title="Swap From & To Vaults"
              style={{ height: 38, padding: "0 10px", display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 700, borderColor: "#0F766E", color: "#0F766E" }}
            >
              ⇄
            </button>

            <div className="field" style={{ margin: 0 }}>
              <label style={{ color: "#059669", fontWeight: 700 }}>To Vault (Cash In / +) *</label>
              <select
                value={targetBankId}
                onChange={e => setTargetBankId(e.target.value)}
                style={{ borderColor: "rgba(5, 150, 105, 0.45)", fontWeight: 600 }}
              >
                {renderOptions()}
              </select>
            </div>
          </div>

          {sameAccount && (
            <div style={{ background: "#FEF2F2", border: "1px solid #FCA5A5", color: "#DC2626", padding: "8px 12px", borderRadius: 8, fontSize: 12.5, fontWeight: 700, marginBottom: 12 }}>
              ⚠️ Source aur Destination vault alag-alag select karein!
            </div>
          )}

          {/* Amount & Remarks */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1.3fr", gap: 12, marginBottom: 14 }}>
            <div className="field" style={{ margin: 0 }}>
              <label>Transfer Amount (PKR) *</label>
              <input
                type="number"
                min="1"
                step="any"
                value={amount}
                onChange={e => setAmount(e.target.value)}
                placeholder="e.g. 50000"
                style={{ fontWeight: 800, fontSize: 16 }}
                required
              />
              {numAmount > 0 && (
                <div className="mono" style={{ fontSize: 12, color: "#0F766E", fontWeight: 700, marginTop: 3 }}>
                  {pkr(numAmount)}
                </div>
              )}
            </div>

            <div className="field" style={{ margin: 0 }}>
              <label>Remarks / Handed Over Note (Optional)</label>
              <input
                type="text"
                value={remarks}
                onChange={e => setRemarks(e.target.value)}
                placeholder="e.g. Sent via office rider / Cash shifted to Park Tower"
              />
            </div>
          </div>

          {exceedsSource && (
            <div style={{ background: "#FFFBEB", border: "1px solid #F59E0B", color: "#92400E", padding: "8px 12px", borderRadius: 8, fontSize: 12, fontWeight: 600, marginBottom: 12, display: "flex", alignItems: "center", gap: 7 }}>
              <AlertTriangle size={15} style={{ flexShrink: 0 }} />
              <span>
                Note: <b>{sourceObj.bankName}</b> ka current balance <b>{pkr(sourceObj.liveBalance)}</b> hai, jo transfer amount ({pkr(numAmount)}) se kam hai. Agar back-dated entry hai toh proceed kar sakte hain.
              </span>
            </div>
          )}

          {/* Live Dual-Entry Ledger Impact Preview */}
          {sourceObj && targetObj && !sameAccount && (
            <div
              style={{
                border: "1.5px solid rgba(15, 118, 110, 0.35)",
                background: "linear-gradient(135deg, rgba(15, 118, 110, 0.04) 0%, rgba(2, 132, 199, 0.04) 100%)",
                borderRadius: 10,
                padding: 12,
                marginBottom: 16
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 800, color: "#0F766E", textTransform: "uppercase", letterSpacing: "0.3px", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
                <Wallet size={14} /> Dual-Entry Cash Sheet &amp; Ledger Impact ({date})
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div style={{ background: "var(--card-bg, #FFFFFF)", border: "1px solid rgba(220, 38, 38, 0.3)", borderLeft: "4px solid #DC2626", borderRadius: 8, padding: "8px 10px" }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "#DC2626", textTransform: "uppercase" }}>
                    − Cash Out (Paid / Minus)
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 800, color: "var(--ink)", marginTop: 2 }}>
                    {sourceObj.bankName}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--ink-muted)", marginTop: 4 }}>
                    Current: <span className="mono">{pkr(sourceObj.liveBalance)}</span>
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 800, color: sourceAfter < 0 ? "#DC2626" : "var(--ink)", marginTop: 2 }}>
                    After Transfer: <span className="mono">{pkr(sourceAfter)}</span>
                  </div>
                </div>

                <div style={{ background: "var(--card-bg, #FFFFFF)", border: "1px solid rgba(5, 150, 105, 0.3)", borderLeft: "4px solid #059669", borderRadius: 8, padding: "8px 10px" }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "#059669", textTransform: "uppercase" }}>
                    + Cash In (Receive / Plus)
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 800, color: "var(--ink)", marginTop: 2 }}>
                    {targetObj.bankName}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--ink-muted)", marginTop: 4 }}>
                    Current: <span className="mono">{pkr(targetObj.liveBalance)}</span>
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 800, color: "#059669", marginTop: 2 }}>
                    After Transfer: <span className="mono">{pkr(targetAfter)}</span>
                  </div>
                </div>
              </div>

              <div style={{ fontSize: 11.5, color: "var(--ink-muted)", marginTop: 8 }}>
                Entry Description: <strong style={{ color: "var(--ink)" }}>{autoDescription}</strong>
              </div>
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!canSubmit}
              style={{
                background: "#0F766E",
                borderColor: "#0F766E",
                color: "#FFFFFF",
                fontWeight: 700,
                opacity: canSubmit ? 1 : 0.55
              }}
            >
              ✅ Confirm &amp; Post Cash Transfer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
