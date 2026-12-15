"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import type {
  AffiliateRecord,
  AffiliateStatus,
  CommissionStatus,
  RegistrationRecord,
  RegistrationStatus,
  SheetsBackendMode,
} from "@/lib/google-sheets";

interface AdminDashboardProps {
  initialAuthenticated: boolean;
  passwordConfigured: boolean;
}

interface RegistrationsResponse {
  configured: boolean;
  mode: SheetsBackendMode;
  sheetId: string | null;
  registrations?: RegistrationRecord[];
  affiliates?: AffiliateRecord[];
  error?: string;
}

type StatusFilter = "ALL" | RegistrationStatus;
type DashboardTab = "clients" | "affiliates";

const COMMISSION_PER_VERIFIED_CLIENT = 50;

const APPS_SCRIPT_SNIPPET = `function doGet(e) {
  var expectedSecret = PropertiesService.getScriptProperties().getProperty("SECRET");
  if (expectedSecret && (!e.parameter || e.parameter.secret !== expectedSecret)) {
    return ContentService.createTextOutput(JSON.stringify({ error: "Unauthorized" }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var clientSheet = ss.getSheets()[0];
  var affSheet = ss.getSheetByName("Affiliates") || ss.insertSheet("Affiliates");
  if (affSheet.getLastRow() === 0) {
    affSheet.appendRow(["Tarikh & Masa", "Affiliate ID", "Nama", "Email", "No Telefon", "Status"]);
  }
  return ContentService.createTextOutput(JSON.stringify({
    version: 4,
    supportsStatusUpdate: true,
    supportsAffiliates: true,
    supportsCommission: true,
    rows: clientSheet.getDataRange().getDisplayValues(),
    affiliateRows: affSheet.getDataRange().getDisplayValues()
  })).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var body = JSON.parse(e.postData.contents || "{}");
  var expectedSecret = PropertiesService.getScriptProperties().getProperty("SECRET");
  if (expectedSecret && body.secret !== expectedSecret) {
    return ContentService.createTextOutput(JSON.stringify({ error: "Unauthorized" }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var clientSheet = ss.getSheets()[0];

  if (body.action === "updateStatus") {
    var rowNumber = Number(body.rowNumber);
    var status = String(body.status || "").trim();
    if (!rowNumber || rowNumber < 2 || !status) {
      return ContentService.createTextOutput(JSON.stringify({ error: "Invalid row or status" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (!clientSheet.getRange(1, 5).getValue()) {
      clientSheet.getRange(1, 5).setValue("Status");
    }
    clientSheet.getRange(rowNumber, 5).setValue(status);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, updated: true }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (body.action === "updateCommission") {
    var commRow = Number(body.rowNumber);
    var commStatus = String(body.commissionStatus || "").trim();
    if (!commRow || commRow < 2 || !commStatus) {
      return ContentService.createTextOutput(JSON.stringify({ error: "Invalid row or commission status" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (!clientSheet.getRange(1, 8).getValue()) {
      clientSheet.getRange(1, 8).setValue("Komisen");
    }
    clientSheet.getRange(commRow, 8).setValue(commStatus);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, updatedCommission: true }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (body.action === "addAffiliate") {
    var affSheet = ss.getSheetByName("Affiliates") || ss.insertSheet("Affiliates");
    if (affSheet.getLastRow() === 0) {
      affSheet.appendRow(["Tarikh & Masa", "Affiliate ID", "Nama", "Email", "No Telefon", "Status"]);
    }
    affSheet.appendRow([
      body.timestamp || "",
      body.affiliateId || "",
      body.name || "",
      body.email || "",
      body.phone || "",
      body.status || "Active"
    ]);
    return ContentService.createTextOutput(JSON.stringify({
      ok: true,
      addedAffiliate: true,
      rowNumber: affSheet.getLastRow()
    })).setMimeType(ContentService.MimeType.JSON);
  }

  if (body.action === "updateAffiliateStatus") {
    var affSheetUpd = ss.getSheetByName("Affiliates");
    var affRow = Number(body.rowNumber);
    var affStatus = String(body.status || "").trim();
    if (!affSheetUpd || !affRow || affRow < 2 || !affStatus) {
      return ContentService.createTextOutput(JSON.stringify({ error: "Invalid affiliate row" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    affSheetUpd.getRange(affRow, 6).setValue(affStatus);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, updatedAffiliate: true }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (clientSheet.getLastRow() === 0) {
    clientSheet.appendRow(["Tarikh & Masa", "Nama", "Email", "No Telefon", "Status", "Affiliate ID", "Nama Affiliate", "Komisen"]);
  } else {
    if (!clientSheet.getRange(1, 5).getValue()) clientSheet.getRange(1, 5).setValue("Status");
    if (!clientSheet.getRange(1, 6).getValue()) clientSheet.getRange(1, 6).setValue("Affiliate ID");
    if (!clientSheet.getRange(1, 7).getValue()) clientSheet.getRange(1, 7).setValue("Nama Affiliate");
    if (!clientSheet.getRange(1, 8).getValue()) clientSheet.getRange(1, 8).setValue("Komisen");
  }
  clientSheet.appendRow([
    body.timestamp || "",
    body.name || "",
    body.email || "",
    body.phone || "",
    body.status || "Pending",
    body.affiliateId || "DIRECT",
    body.affiliateName || "-",
    body.commissionStatus || "Unpaid"
  ]);
  return ContentService.createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}`;

function formatWhatsAppTarget(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("0")) {
    return `60${digits.slice(1)}`;
  }
  if (/^1\d{8,9}$/.test(digits)) {
    return `60${digits}`;
  }
  return digits;
}

function getTodayMalaysiaPrefix(): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

export default function AdminDashboard({
  initialAuthenticated,
  passwordConfigured,
}: AdminDashboardProps) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [activeTab, setActiveTab] = useState<DashboardTab>("clients");
  const [origin, setOrigin] = useState("");
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [configured, setConfigured] = useState(true);
  const [mode, setMode] = useState<SheetsBackendMode>("unconfigured");
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [registrations, setRegistrations] = useState<RegistrationRecord[]>([]);
  const [affiliates, setAffiliates] = useState<AffiliateRecord[]>([]);

  const [updatingRow, setUpdatingRow] = useState<number | null>(null);
  const [updatingCommissionRow, setUpdatingCommissionRow] = useState<number | null>(null);
  const [updatingAffRow, setUpdatingAffRow] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [affiliateFilter, setAffiliateFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedAffId, setCopiedAffId] = useState<string | null>(null);

  // Selected affiliate for Commission Detail Modal
  const [selectedAffiliateId, setSelectedAffiliateId] = useState<string | null>(null);

  // Add affiliate form state
  const [affName, setAffName] = useState("");
  const [affPhone, setAffPhone] = useState("");
  const [affEmail, setAffEmail] = useState("");
  const [affCode, setAffCode] = useState("");
  const [addingAff, setAddingAff] = useState(false);
  const [affFormError, setAffFormError] = useState<string | null>(null);
  const [affFormSuccess, setAffFormSuccess] = useState<string | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    if (!selectedAffiliateId) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedAffiliateId(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedAffiliateId]);

  const loadRegistrations = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    setActionError(null);

    try {
      const res = await fetch("/api/registrations", { cache: "no-store" });
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }

      const data = (await res.json()) as RegistrationsResponse;
      setConfigured(Boolean(data.configured));
      setMode(data.mode ?? "unconfigured");
      setSheetId(data.sheetId ?? null);

      if (!res.ok) {
        setFetchError(data.error || "Gagal memuatkan senarai pendaftar.");
        setRegistrations([]);
        setAffiliates([]);
        return;
      }

      setRegistrations(data.registrations ?? []);
      setAffiliates(data.affiliates ?? []);
    } catch {
      setFetchError("Ralat rangkaian semasa menghubungi pelayan.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authenticated) {
      void loadRegistrations();
    }
  }, [authenticated, loadRegistrations]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoginError(null);
    setLoggingIn(true);

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      const data = (await res.json()) as { authenticated?: boolean; error?: string };
      if (!res.ok || !data.authenticated) {
        setLoginError(data.error || "Log masuk gagal.");
        return;
      }

      setPassword("");
      setAuthenticated(true);
    } catch {
      setLoginError("Ralat rangkaian semasa log masuk.");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    setAuthenticated(false);
    setRegistrations([]);
    setAffiliates([]);
    setSelectedAffiliateId(null);
  };

  const handleUpdateStatus = async (
    rowNumber: number,
    nextStatus: RegistrationStatus
  ) => {
    setActionError(null);
    setUpdatingRow(rowNumber);

    try {
      const res = await fetch("/api/registrations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rowNumber, status: nextStatus }),
      });

      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }

      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setActionError(data.error || "Gagal mengemas kini status pendaftar.");
        return;
      }

      setRegistrations((prev) =>
        prev.map((item) =>
          item.rowNumber === rowNumber ? { ...item, status: nextStatus } : item
        )
      );
    } catch {
      setActionError("Ralat rangkaian semasa mengemas kini status.");
    } finally {
      setUpdatingRow(null);
    }
  };

  const handleUpdateCommission = async (
    rowNumber: number,
    nextCommission: CommissionStatus
  ) => {
    setActionError(null);
    setUpdatingCommissionRow(rowNumber);

    try {
      const res = await fetch("/api/registrations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rowNumber, commissionStatus: nextCommission }),
      });

      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }

      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setActionError(data.error || "Gagal mengemas kini status komisen.");
        return;
      }

      setRegistrations((prev) =>
        prev.map((item) =>
          item.rowNumber === rowNumber
            ? { ...item, commissionStatus: nextCommission }
            : item
        )
      );
    } catch {
      setActionError("Ralat rangkaian semasa mengemas kini status komisen.");
    } finally {
      setUpdatingCommissionRow(null);
    }
  };

  const handleAddAffiliate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAffFormError(null);
    setAffFormSuccess(null);

    if (!affName.trim() || !affPhone.trim()) {
      setAffFormError("Sila isi Nama Affiliate dan No Telefon.");
      return;
    }

    setAddingAff(true);
    try {
      const res = await fetch("/api/affiliates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: affName.trim(),
          phone: affPhone.trim(),
          email: affEmail.trim() || undefined,
          affiliateId: affCode.trim() || undefined,
        }),
      });

      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }

      const data = (await res.json()) as {
        ok?: boolean;
        affiliate?: AffiliateRecord;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.affiliate) {
        setAffFormError(data.error || "Gagal mendaftar affiliate baharu.");
        return;
      }

      setAffiliates((prev) => [data.affiliate!, ...prev]);
      setAffFormSuccess(
        `Affiliate "${data.affiliate.name}" berjaya didaftarkan dengan ID ${data.affiliate.affiliateId}.`
      );
      setAffName("");
      setAffPhone("");
      setAffEmail("");
      setAffCode("");
    } catch {
      setAffFormError("Ralat rangkaian semasa mendaftar affiliate.");
    } finally {
      setAddingAff(false);
    }
  };

  const handleToggleAffiliateStatus = async (affiliate: AffiliateRecord) => {
    setActionError(null);
    setUpdatingAffRow(affiliate.rowNumber);
    const nextStatus: AffiliateStatus =
      affiliate.status === "Active" ? "Inactive" : "Active";

    try {
      const res = await fetch("/api/affiliates", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rowNumber: affiliate.rowNumber,
          status: nextStatus,
        }),
      });

      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }

      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setActionError(data.error || "Gagal mengemas kini status affiliate.");
        return;
      }

      setAffiliates((prev) =>
        prev.map((item) =>
          item.rowNumber === affiliate.rowNumber
            ? { ...item, status: nextStatus }
            : item
        )
      );
    } catch {
      setActionError("Ralat rangkaian semasa mengemas kini status affiliate.");
    } finally {
      setUpdatingAffRow(null);
    }
  };

  const getAffiliateLink = (affiliateId: string) => {
    const base = origin || "";
    return `${base}/?ref=${encodeURIComponent(affiliateId)}`;
  };

  const handleCopyAffiliateLink = async (affiliateId: string) => {
    try {
      await navigator.clipboard.writeText(getAffiliateLink(affiliateId));
      setCopiedAffId(affiliateId);
      setTimeout(() => setCopiedAffId(null), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const statusCounts = useMemo(() => {
    let pending = 0;
    let verified = 0;
    let rejected = 0;
    for (const item of registrations) {
      if (item.status === "Verified") verified++;
      else if (item.status === "Rejected") rejected++;
      else pending++;
    }
    return { pending, verified, rejected };
  }, [registrations]);

  const affiliateStatsMap = useMemo(() => {
    const map = new Map<
      string,
      {
        total: number;
        verified: number;
        credited: number;
        totalCommission: number;
        creditedCommission: number;
        balanceCommission: number;
      }
    >();

    for (const reg of registrations) {
      const key = reg.affiliateId.toUpperCase();
      const current = map.get(key) ?? {
        total: 0,
        verified: 0,
        credited: 0,
        totalCommission: 0,
        creditedCommission: 0,
        balanceCommission: 0,
      };
      current.total += 1;
      if (reg.status === "Verified") {
        current.verified += 1;
        if (reg.commissionStatus === "Credited") {
          current.credited += 1;
        }
      }
      current.totalCommission = current.verified * COMMISSION_PER_VERIFIED_CLIENT;
      current.creditedCommission = current.credited * COMMISSION_PER_VERIFIED_CLIENT;
      current.balanceCommission =
        current.totalCommission - current.creditedCommission;
      map.set(key, current);
    }
    return map;
  }, [registrations]);

  const totalUnpaidCommission = useMemo(() => {
    let balance = 0;
    for (const reg of registrations) {
      if (
        reg.affiliateId !== "DIRECT" &&
        reg.status === "Verified" &&
        reg.commissionStatus !== "Credited"
      ) {
        balance += COMMISSION_PER_VERIFIED_CLIENT;
      }
    }
    return balance;
  }, [registrations]);

  const selectedAffiliate = useMemo(() => {
    if (!selectedAffiliateId) return null;
    return (
      affiliates.find(
        (a) => a.affiliateId.toUpperCase() === selectedAffiliateId.toUpperCase()
      ) ?? null
    );
  }, [affiliates, selectedAffiliateId]);

  const selectedAffiliateClients = useMemo(() => {
    if (!selectedAffiliateId) return [];
    return registrations.filter(
      (reg) => reg.affiliateId.toUpperCase() === selectedAffiliateId.toUpperCase()
    );
  }, [registrations, selectedAffiliateId]);

  const selectedAffiliateSummary = useMemo(() => {
    if (!selectedAffiliateId) {
      return {
        total: 0,
        verified: 0,
        credited: 0,
        totalCommission: 0,
        creditedCommission: 0,
        balanceCommission: 0,
      };
    }
    return (
      affiliateStatsMap.get(selectedAffiliateId.toUpperCase()) ?? {
        total: 0,
        verified: 0,
        credited: 0,
        totalCommission: 0,
        creditedCommission: 0,
        balanceCommission: 0,
      }
    );
  }, [affiliateStatsMap, selectedAffiliateId]);

  const filteredRegistrations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return registrations.filter((item) => {
      if (statusFilter !== "ALL" && item.status !== statusFilter) {
        return false;
      }
      if (
        affiliateFilter !== "ALL" &&
        item.affiliateId.toUpperCase() !== affiliateFilter.toUpperCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q) ||
        item.timestamp.toLowerCase().includes(q) ||
        item.affiliateId.toLowerCase().includes(q) ||
        item.affiliateName.toLowerCase().includes(q)
      );
    });
  }, [registrations, searchQuery, statusFilter, affiliateFilter]);

  const todayCount = useMemo(() => {
    const todayPrefix = getTodayMalaysiaPrefix();
    return registrations.filter((item) => item.timestamp.startsWith(todayPrefix)).length;
  }, [registrations]);

  const activeAffiliateCount = useMemo(
    () => affiliates.filter((a) => a.status === "Active").length,
    [affiliates]
  );

  const handleExportCsv = () => {
    if (filteredRegistrations.length === 0) return;

    const header = [
      "Tarikh & Masa",
      "Nama",
      "Email",
      "No Telefon",
      "Affiliate ID",
      "Nama Affiliate",
      "Status",
      "Komisen (RM50)",
    ]
      .map(escapeCsvCell)
      .join(",");
    const rows = filteredRegistrations.map((item) =>
      [
        item.timestamp,
        item.name,
        item.email,
        item.phone,
        item.affiliateId,
        item.affiliateName,
        item.status,
        item.status === "Verified" ? item.commissionStatus : "Tidak Layak",
      ]
        .map(escapeCsvCell)
        .join(",")
    );
    const csv = [header, ...rows].join("\n");

    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `ladynaco-registrations-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_SNIPPET);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  if (!authenticated) {
    return (
      <div className="admin-login-shell">
        <div className="admin-login-card">
          <div className="admin-login-brand">
            <span className="navbar-badge">LADY NACO</span>
            <span className="admin-pill">ADMIN</span>
          </div>

          <h1 className="admin-login-title">Log Masuk Dashboard Admin</h1>
          <p className="admin-login-subtitle">
            Masukkan kata laluan admin untuk mengurus affiliate, komisen RM50, dan senarai
            pendaftaran client daripada Google Sheets.
          </p>

          {!passwordConfigured && (
            <div className="admin-alert admin-alert-warn">
              <strong>ADMIN_PASSWORD belum ditetapkan.</strong> Tambah{" "}
              <code>ADMIN_PASSWORD</code> dalam <code>.env.local</code> atau Vercel Environment
              Variables sebelum log masuk.
            </div>
          )}

          <form onSubmit={handleLogin} className="modal-form">
            <div className="form-group">
              <label htmlFor="admin-password" className="form-label">
                Kata Laluan Admin
              </label>
              <input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                placeholder="Masukkan kata laluan..."
                className="form-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            {loginError && (
              <p className="form-error" role="alert">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              className="admin-primary-btn"
              disabled={loggingIn || !passwordConfigured}
            >
              {loggingIn ? "Mengesahkan..." : "Masuk Dashboard"}
            </button>
          </form>

          <div className="admin-login-footer">
            <Link href="/" className="admin-back-link">
              ← Kembali ke Landing Page
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-shell">
      <header className="navbar">
        <div className="navbar-inner">
          <div className="admin-nav-left">
            <Link href="/" className="navbar-brand">
              <span className="navbar-badge">LADY NACO</span>
            </Link>
            <span className="admin-pill">DASHBOARD ADMIN</span>
          </div>

          <div className="admin-nav-actions">
            <Link href="/" className="admin-ghost-btn">
              Landing Page
            </Link>
            <button
              type="button"
              className="admin-ghost-btn"
              onClick={loadRegistrations}
              disabled={loading}
            >
              {loading ? "Memuat..." : "Muat Semula"}
            </button>
            <button
              type="button"
              className="admin-ghost-btn"
              onClick={handleExportCsv}
              disabled={filteredRegistrations.length === 0}
            >
              Export CSV
            </button>
            <button type="button" className="admin-logout-btn" onClick={handleLogout}>
              Log Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="admin-main">
        <section className="admin-stats-grid">
          <div className="admin-stat-card">
            <span className="admin-stat-label">Jumlah Client</span>
            <strong className="admin-stat-value">{registrations.length}</strong>
            <span className="admin-stat-sub">Hari ini: {todayCount}</span>
          </div>

          <div className="admin-stat-card">
            <span className="admin-stat-label">Pending / Verified / Rejected</span>
            <strong className="admin-stat-value">
              <span className="admin-stat-pending">{statusCounts.pending}</span>
              {" / "}
              <span className="admin-stat-verified">{statusCounts.verified}</span>
              {" / "}
              <span className="admin-stat-rejected">{statusCounts.rejected}</span>
            </strong>
          </div>

          <div className="admin-stat-card">
            <span className="admin-stat-label">Baki Komisen Belum Kredit</span>
            <strong className="admin-stat-value admin-stat-pending">
              RM{totalUnpaidCommission}
            </strong>
            <span className="admin-stat-sub">RM50 per client Verified</span>
          </div>

          <div className="admin-stat-card">
            <span className="admin-stat-label">Affiliate Aktif</span>
            <strong className="admin-stat-value">{activeAffiliateCount}</strong>
            <span className="admin-stat-sub">
              {configured
                ? mode === "apps-script"
                  ? "Sheets: Apps Script"
                  : "Sheets: Service API"
                : "Sheets belum disambung"}
              {sheetId && (
                <>
                  {" · "}
                  <a
                    href={`https://docs.google.com/spreadsheets/d/${sheetId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="admin-sheet-link"
                  >
                    Buka Sheet ↗
                  </a>
                </>
              )}
            </span>
          </div>
        </section>

        {!configured && (
          <section className="admin-setup-card">
            <h2 className="admin-setup-title">
              Sambungkan Google Sheets (Tanpa Database)
            </h2>
            <p className="admin-setup-desc">
              Pilih salah satu cara di bawah dan masukkan pembolehubah ke dalam{" "}
              <code>.env.local</code> (tempatan) atau <strong>Vercel Environment Variables</strong>:
            </p>

            <div className="admin-setup-options">
              <div className="admin-setup-box">
                <h3>Pilihan A (Paling Mudah): Google Apps Script</h3>
                <ol>
                  <li>Buka Google Sheet baharu.</li>
                  <li>
                    Klik <strong>Extensions → Apps Script</strong> dan tampal kod ini:
                  </li>
                </ol>
                <div className="admin-code-wrap">
                  <button
                    type="button"
                    className="admin-copy-btn"
                    onClick={handleCopySnippet}
                  >
                    {copiedScript ? "Disalin!" : "Salin Kod"}
                  </button>
                  <pre className="admin-code-block">{APPS_SCRIPT_SNIPPET}</pre>
                </div>
                <ol start={3}>
                  <li>
                    Klik <strong>Deploy → New deployment → Web app</strong> (Execute as:{" "}
                    <em>Me</em>, Who has access: <em>Anyone</em>).
                  </li>
                  <li>
                    Salin Web App URL ke <code>GOOGLE_APPS_SCRIPT_URL</code> dalam{" "}
                    <code>.env.local</code> / Vercel.
                  </li>
                </ol>
              </div>

              <div className="admin-setup-box">
                <h3>Pilihan B: Google Sheets API (Service Account)</h3>
                <ol>
                  <li>Aktifkan Google Sheets API di Google Cloud Console &amp; cipta Service Account.</li>
                  <li>Share Google Sheet anda dengan email Service Account sebagai <strong>Editor</strong>.</li>
                  <li>
                    Tetapkan <code>GOOGLE_SHEET_ID</code>,{" "}
                    <code>GOOGLE_SERVICE_ACCOUNT_EMAIL</code>, dan{" "}
                    <code>GOOGLE_PRIVATE_KEY</code> dalam <code>.env.local</code> / Vercel.
                  </li>
                </ol>
              </div>
            </div>
          </section>
        )}

        {fetchError && (
          <div className="admin-alert admin-alert-error" role="alert">
            <strong>Ralat Google Sheets:</strong> {fetchError}
          </div>
        )}

        {actionError && (
          <div className="admin-alert admin-alert-error" role="alert">
            <strong>Ralat Kemas Kini:</strong> {actionError}
          </div>
        )}

        <div className="admin-main-tabs" role="tablist" aria-label="Bahagian Dashboard">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "clients"}
            className={`admin-main-tab ${activeTab === "clients" ? "admin-main-tab-active" : ""
              }`}
            onClick={() => setActiveTab("clients")}
          >
            Senarai Pendaftar Client ({registrations.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "affiliates"}
            className={`admin-main-tab ${activeTab === "affiliates" ? "admin-main-tab-active" : ""
              }`}
            onClick={() => setActiveTab("affiliates")}
          >
            Urus Affiliate &amp; Komisen ({affiliates.length})
          </button>
        </div>

        {activeTab === "clients" ? (
          <section className="admin-table-card">
            <div className="admin-table-toolbar">
              <div>
                <h2 className="admin-table-title">Senarai Pendaftar Client</h2>
                <p className="admin-table-count">
                  Menunjukkan {filteredRegistrations.length} daripada{" "}
                  {registrations.length} rekod (terbaru di atas)
                </p>
              </div>

              <div className="admin-toolbar-controls">
                <div className="admin-filter-group" role="tablist" aria-label="Tapis status">
                  {(
                    [
                      { key: "ALL", label: `Semua (${registrations.length})` },
                      { key: "Pending", label: `Pending (${statusCounts.pending})` },
                      { key: "Verified", label: `Verified (${statusCounts.verified})` },
                      { key: "Rejected", label: `Rejected (${statusCounts.rejected})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={statusFilter === tab.key}
                      className={`admin-filter-btn ${statusFilter === tab.key ? "admin-filter-btn-active" : ""
                        }`}
                      onClick={() => setStatusFilter(tab.key)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <select
                  aria-label="Tapis ikut affiliate"
                  className="admin-select-input"
                  value={affiliateFilter}
                  onChange={(e) => setAffiliateFilter(e.target.value)}
                >
                  <option value="ALL">Semua Affiliate</option>
                  <option value="DIRECT">Direct (Tanpa Link)</option>
                  {affiliates.map((aff) => (
                    <option key={aff.affiliateId} value={aff.affiliateId}>
                      {aff.name} ({aff.affiliateId})
                    </option>
                  ))}
                </select>

                <input
                  type="search"
                  placeholder="Cari nama, email, telefon, affiliate..."
                  className="admin-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            {loading ? (
              <div className="admin-empty-state">
                Memuatkan rekod daripada Google Sheets...
              </div>
            ) : filteredRegistrations.length === 0 ? (
              <div className="admin-empty-state">
                {registrations.length === 0
                  ? "Belum ada client mendaftar lagi."
                  : "Tiada rekod sepadan dengan tapisan atau carian anda."}
              </div>
            ) : (
              <div className="admin-table-scroll">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Tarikh &amp; Masa</th>
                      <th>Nama</th>
                      <th>Email</th>
                      <th>No Telefon</th>
                      <th>Affiliate</th>
                      <th>Status</th>
                      <th>Tindakan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRegistrations.map((item, idx) => {
                      const waTarget = formatWhatsAppTarget(item.phone);
                      const waFollowUp = waTarget
                        ? `https://wa.me/${waTarget}?text=${encodeURIComponent(
                          `Hai ${item.name}, terima kasih kerana mendaftar dengan Lady Naco!`
                        )}`
                        : null;
                      const isUpdating = updatingRow === item.rowNumber;

                      return (
                        <tr key={`${item.rowNumber}-${item.timestamp}-${item.phone}`}>
                          <td className="admin-cell-muted">{idx + 1}</td>
                          <td className="admin-cell-nowrap">{item.timestamp || "-"}</td>
                          <td className="admin-cell-strong">{item.name || "-"}</td>
                          <td>
                            {item.email ? (
                              <a href={`mailto:${item.email}`} className="admin-link">
                                {item.email}
                              </a>
                            ) : (
                              "-"
                            )}
                          </td>
                          <td className="admin-cell-nowrap">{item.phone || "-"}</td>
                          <td>
                            {item.affiliateId === "DIRECT" ? (
                              <span className="admin-aff-direct">Direct</span>
                            ) : (
                              <button
                                type="button"
                                className="admin-aff-cell-btn"
                                onClick={() => setSelectedAffiliateId(item.affiliateId)}
                                title="Klik untuk lihat senarai client & komisen affiliate ini"
                              >
                                <span className="admin-aff-code">{item.affiliateId}</span>
                                {item.affiliateName && item.affiliateName !== "-" && (
                                  <span className="admin-aff-name-link">
                                    {item.affiliateName}
                                  </span>
                                )}
                              </button>
                            )}
                          </td>
                          <td>
                            <span
                              className={`admin-status-badge admin-status-${item.status.toLowerCase()}`}
                            >
                              {item.status}
                            </span>
                          </td>
                          <td>
                            <div className="admin-row-actions">
                              <button
                                type="button"
                                className="admin-action-btn admin-btn-verify"
                                disabled={isUpdating || item.status === "Verified"}
                                onClick={() =>
                                  handleUpdateStatus(item.rowNumber, "Verified")
                                }
                              >
                                {isUpdating ? "..." : "✓ Verify"}
                              </button>

                              <button
                                type="button"
                                className="admin-action-btn admin-btn-reject"
                                disabled={isUpdating || item.status === "Rejected"}
                                onClick={() =>
                                  handleUpdateStatus(item.rowNumber, "Rejected")
                                }
                              >
                                {isUpdating ? "..." : "✕ Reject"}
                              </button>

                              {item.status !== "Pending" && (
                                <button
                                  type="button"
                                  className="admin-action-btn admin-btn-reset"
                                  disabled={isUpdating}
                                  onClick={() =>
                                    handleUpdateStatus(item.rowNumber, "Pending")
                                  }
                                >
                                  Reset
                                </button>
                              )}

                              {waFollowUp && (
                                <a
                                  href={waFollowUp}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="admin-wa-pill"
                                >
                                  WhatsApp
                                </a>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : (
          <div className="admin-affiliate-layout">
            <section className="admin-table-card admin-aff-form-card">
              <div className="admin-table-toolbar">
                <div>
                  <h2 className="admin-table-title">Daftar Affiliate Baharu</h2>
                  <p className="admin-table-count">
                    Admin daftarkan affiliate di sini untuk jana ID &amp; link rujukan unik mereka.
                  </p>
                </div>
              </div>

              <form className="admin-aff-form" onSubmit={handleAddAffiliate}>
                <div className="admin-aff-grid">
                  <div className="form-group">
                    <label htmlFor="aff-name" className="form-label">
                      Nama Affiliate *
                    </label>
                    <input
                      id="aff-name"
                      type="text"
                      placeholder="Contoh: Ahmad Sufian"
                      className="form-input"
                      value={affName}
                      onChange={(e) => setAffName(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="aff-phone" className="form-label">
                      No Telefon *
                    </label>
                    <input
                      id="aff-phone"
                      type="tel"
                      placeholder="Contoh: 0192931203"
                      className="form-input"
                      value={affPhone}
                      onChange={(e) => setAffPhone(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="aff-email" className="form-label">
                      Email (Opsyenal)
                    </label>
                    <input
                      id="aff-email"
                      type="email"
                      placeholder="Contoh: sufian@email.com"
                      className="form-input"
                      value={affEmail}
                      onChange={(e) => setAffEmail(e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="aff-code" className="form-label">
                      Kod ID (Opsyenal — auto jika kosong)
                    </label>
                    <input
                      id="aff-code"
                      type="text"
                      placeholder="Contoh: SUFIAN atau LN001"
                      className="form-input"
                      value={affCode}
                      onChange={(e) => setAffCode(e.target.value)}
                    />
                  </div>
                </div>

                {affFormError && (
                  <p className="form-error" role="alert">
                    {affFormError}
                  </p>
                )}

                {affFormSuccess && (
                  <p className="admin-form-success" role="status">
                    {affFormSuccess}
                  </p>
                )}

                <div>
                  <button
                    type="submit"
                    className="admin-primary-btn admin-aff-submit"
                    disabled={addingAff}
                  >
                    {addingAff ? "Mendaftarkan..." : "+ Daftar Affiliate & Jana Link"}
                  </button>
                </div>
              </form>
            </section>

            <section className="admin-table-card">
              <div className="admin-table-toolbar">
                <div>
                  <h2 className="admin-table-title">Senarai Affiliate &amp; Komisen</h2>
                  <p className="admin-table-count">
                    Tekan pada <strong>Nama Affiliate</strong> untuk lihat senarai client bawah
                    mereka, jumlah komisen (RM50/Verified), baki, dan tandakan kredit.
                  </p>
                </div>
              </div>

              {loading ? (
                <div className="admin-empty-state">Memuatkan senarai affiliate...</div>
              ) : affiliates.length === 0 ? (
                <div className="admin-empty-state">
                  Belum ada affiliate didaftarkan lagi. Tambah affiliate pertama di atas!
                </div>
              ) : (
                <div className="admin-table-scroll">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Kod ID</th>
                        <th>Nama Affiliate</th>
                        <th>No Telefon &amp; Email</th>
                        <th>Client &amp; Komisen</th>
                        <th>Link Affiliate</th>
                        <th>Status</th>
                        <th>Tindakan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {affiliates.map((aff) => {
                        const stats = affiliateStatsMap.get(
                          aff.affiliateId.toUpperCase()
                        ) ?? {
                          total: 0,
                          verified: 0,
                          credited: 0,
                          totalCommission: 0,
                          creditedCommission: 0,
                          balanceCommission: 0,
                        };
                        const refLink = getAffiliateLink(aff.affiliateId);
                        const waTarget = formatWhatsAppTarget(aff.phone);
                        const waSendLink = waTarget
                          ? `https://wa.me/${waTarget}?text=${encodeURIComponent(
                            `Hai ${aff.name}, ini link Affiliate Lady Naco anda (ID: ${aff.affiliateId}):\n${refLink}\n\nKongsi link ini kepada prospek anda supaya pendaftaran direkodkan di bawah nama anda.`
                          )}`
                          : null;
                        const isUpdatingAff = updatingAffRow === aff.rowNumber;

                        return (
                          <tr key={`${aff.rowNumber}-${aff.affiliateId}`}>
                            <td>
                              <span className="admin-aff-code">{aff.affiliateId}</span>
                            </td>
                            <td>
                              <button
                                type="button"
                                className="admin-aff-name-trigger"
                                onClick={() => setSelectedAffiliateId(aff.affiliateId)}
                              >
                                <span className="admin-aff-name-title">{aff.name}</span>
                                <span className="admin-aff-name-hint">
                                  Lihat client &amp; komisen →
                                </span>
                              </button>
                            </td>
                            <td>
                              <div className="admin-aff-contact">
                                <span>{aff.phone || "-"}</span>
                                {aff.email && (
                                  <span className="admin-cell-muted">{aff.email}</span>
                                )}
                              </div>
                            </td>
                            <td>
                              <button
                                type="button"
                                className="admin-client-count-btn"
                                onClick={() => setSelectedAffiliateId(aff.affiliateId)}
                              >
                                <div>
                                  <strong>{stats.total}</strong> Client ({stats.verified}{" "}
                                  Verified)
                                </div>
                                <div className="admin-comm-inline">
                                  Total: RM{stats.totalCommission} ·{" "}
                                  <span
                                    className={
                                      stats.balanceCommission > 0
                                        ? "admin-comm-due"
                                        : "admin-comm-clear"
                                    }
                                  >
                                    Baki: RM{stats.balanceCommission}
                                  </span>
                                </div>
                              </button>
                            </td>
                            <td>
                              <div className="admin-link-cell">
                                <code className="admin-ref-url">{refLink}</code>
                                <button
                                  type="button"
                                  className="admin-action-btn admin-btn-reset"
                                  onClick={() => handleCopyAffiliateLink(aff.affiliateId)}
                                >
                                  {copiedAffId === aff.affiliateId
                                    ? "Disalin!"
                                    : "Salin Link"}
                                </button>
                              </div>
                            </td>
                            <td>
                              <span
                                className={`admin-status-badge ${aff.status === "Active"
                                  ? "admin-status-verified"
                                  : "admin-status-rejected"
                                  }`}
                              >
                                {aff.status}
                              </span>
                            </td>
                            <td>
                              <div className="admin-row-actions">
                                {waSendLink && (
                                  <a
                                    href={waSendLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="admin-wa-pill"
                                  >
                                    Hantar Link WA
                                  </a>
                                )}
                                <button
                                  type="button"
                                  className="admin-action-btn admin-btn-reset"
                                  disabled={isUpdatingAff}
                                  onClick={() => handleToggleAffiliateStatus(aff)}
                                >
                                  {isUpdatingAff
                                    ? "..."
                                    : aff.status === "Active"
                                      ? "Nyahaktif"
                                      : "Aktifkan"}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {selectedAffiliateId && (
        <div
          className="modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedAffiliateId(null);
            }
          }}
        >
          <div
            className="admin-detail-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="affiliate-detail-title"
          >
            <div className="modal-header">
              <div>
                <div className="admin-detail-title-row">
                  <h2 id="affiliate-detail-title" className="modal-title">
                    {selectedAffiliate?.name ?? selectedAffiliateClients[0]?.affiliateName ?? selectedAffiliateId}
                  </h2>
                  <span className="admin-aff-code">{selectedAffiliateId}</span>
                </div>
                <p className="modal-subtitle">
                  {selectedAffiliate
                    ? `No Telefon: ${selectedAffiliate.phone || "-"} ${selectedAffiliate.email ? `· ${selectedAffiliate.email}` : ""
                    }`
                    : "Senarai client & kiraan komisen RM50 bagi setiap client Verified."}
                </p>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="Tutup paparan komisen affiliate"
                onClick={() => setSelectedAffiliateId(null)}
              >
                ×
              </button>
            </div>

            <div className="admin-comm-summary-grid">
              <div className="admin-comm-card">
                <span className="admin-stat-label">Total Komisen (Verified)</span>
                <strong className="admin-comm-value">
                  RM{selectedAffiliateSummary.totalCommission}
                </strong>
                <span className="admin-stat-sub">
                  {selectedAffiliateSummary.verified} Verified × RM{COMMISSION_PER_VERIFIED_CLIENT}
                </span>
              </div>

              <div className="admin-comm-card">
                <span className="admin-stat-label">Sudah Dikreditkan</span>
                <strong className="admin-comm-value admin-stat-verified">
                  RM{selectedAffiliateSummary.creditedCommission}
                </strong>
                <span className="admin-stat-sub">
                  {selectedAffiliateSummary.credited} daripada{" "}
                  {selectedAffiliateSummary.verified} Verified
                </span>
              </div>

              <div className="admin-comm-card admin-comm-card-highlight">
                <span className="admin-stat-label">Baki Perlu Dapat</span>
                <strong className="admin-comm-value admin-stat-pending">
                  RM{selectedAffiliateSummary.balanceCommission}
                </strong>
                <span className="admin-stat-sub">
                  {selectedAffiliateSummary.verified - selectedAffiliateSummary.credited} client
                  belum dikreditkan
                </span>
              </div>
            </div>

            {actionError && (
              <div className="admin-alert admin-alert-error" role="alert">
                {actionError}
              </div>
            )}

            <div className="admin-detail-table-wrap">
              {selectedAffiliateClients.length === 0 ? (
                <div className="admin-empty-state">
                  Belum ada client yang mendaftar melalui link affiliate ini.
                </div>
              ) : (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Tarikh &amp; Masa</th>
                      <th>Nama Client</th>
                      <th>No Telefon</th>
                      <th>Status Client</th>
                      <th>Komisen RM50</th>
                      <th>Tindakan Kredit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedAffiliateClients.map((client, idx) => {
                      const isVerified = client.status === "Verified";
                      const isCredited = isVerified && client.commissionStatus === "Credited";
                      const isBusy = updatingCommissionRow === client.rowNumber;
                      const waTarget = formatWhatsAppTarget(client.phone);

                      return (
                        <tr key={`${client.rowNumber}-${client.timestamp}-${client.phone}`}>
                          <td className="admin-cell-muted">{idx + 1}</td>
                          <td className="admin-cell-nowrap">{client.timestamp || "-"}</td>
                          <td className="admin-cell-strong">{client.name}</td>
                          <td className="admin-cell-nowrap">
                            {waTarget ? (
                              <a
                                href={`https://wa.me/${waTarget}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="admin-link"
                              >
                                {client.phone}
                              </a>
                            ) : (
                              client.phone || "-"
                            )}
                          </td>
                          <td>
                            <span
                              className={`admin-status-badge admin-status-${client.status.toLowerCase()}`}
                            >
                              {client.status}
                            </span>
                          </td>
                          <td>
                            {!isVerified ? (
                              <span className="admin-aff-direct">
                                Tidak Layak (Belum Verified)
                              </span>
                            ) : isCredited ? (
                              <span className="admin-status-badge admin-status-verified">
                                ✓ Sudah Kredit RM50
                              </span>
                            ) : (
                              <span className="admin-status-badge admin-status-pending">
                                Belum Kredit RM50
                              </span>
                            )}
                          </td>
                          <td>
                            {!isVerified ? (
                              <span className="admin-cell-muted">-</span>
                            ) : isCredited ? (
                              <button
                                type="button"
                                className="admin-action-btn admin-btn-reset"
                                disabled={isBusy}
                                onClick={() =>
                                  handleUpdateCommission(client.rowNumber, "Unpaid")
                                }
                              >
                                {isBusy ? "..." : "Batal Kredit"}
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="admin-action-btn admin-btn-verify"
                                disabled={isBusy}
                                onClick={() =>
                                  handleUpdateCommission(client.rowNumber, "Credited")
                                }
                              >
                                {isBusy ? "..." : "✓ Tandai Dah Kredit"}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
