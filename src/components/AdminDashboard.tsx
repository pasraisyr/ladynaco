"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import type { AdminSession } from "@/lib/admin-auth";
import type {
  AffiliateStatus,
  CommissionStatus,
  InviteRecord,
  PublicAffiliateSummary,
  RegistrationRecord,
  RegistrationStatus,
  SheetsBackendMode,
} from "@/lib/google-sheets";
import {
  ADDON_FACE_TO_FACE,
  COMMISSION_PER_VERIFIED_CLIENT,
  PACKAGES,
  formatPackageLabel,
  formatWhatsAppTarget,
} from "@/lib/packages";

interface AdminDashboardProps {
  initialSession: AdminSession | null;
  passwordConfigured: boolean;
}

interface RegistrationsResponse {
  configured: boolean;
  mode: SheetsBackendMode;
  sheetId: string | null;
  supportsInvites?: boolean;
  registrations?: RegistrationRecord[];
  affiliates?: PublicAffiliateSummary[];
  invites?: InviteRecord[];
  error?: string;
}

type StatusFilter = "ALL" | RegistrationStatus;
type DashboardTab = "invites" | "clients" | "affiliates";

const APPS_SCRIPT_SNIPPET = `function doGet(e) {
  var expectedSecret = PropertiesService.getScriptProperties().getProperty("SECRET");
  if (expectedSecret && (!e.parameter || e.parameter.secret !== expectedSecret)) {
    return ContentService.createTextOutput(JSON.stringify({ error: "Unauthorized" }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var clientSheet = ss.getSheets()[0];
  var affSheet = ss.getSheetByName("Affiliates") || ss.insertSheet("Affiliates");
  var invSheet = ss.getSheetByName("Invites") || ss.insertSheet("Invites");
  if (affSheet.getLastRow() === 0) {
    affSheet.appendRow(["Tarikh & Masa", "Affiliate ID", "Nama", "Email", "No Telefon", "Status", "Password Hash", "Upline ID"]);
  }
  if (invSheet.getLastRow() === 0) {
    invSheet.appendRow(["Tarikh & Masa", "Kod Jemputan", "Upline ID", "Nama Upline", "Pakej", "Nota", "Status", "Digunakan Pada", "Digunakan Oleh"]);
  }
  return ContentService.createTextOutput(JSON.stringify({
    version: 5,
    supportsStatusUpdate: true,
    supportsAffiliates: true,
    supportsCommission: true,
    supportsInvites: true,
    rows: clientSheet.getDataRange().getDisplayValues(),
    affiliateRows: affSheet.getDataRange().getDisplayValues(),
    inviteRows: invSheet.getDataRange().getDisplayValues()
  })).setMimeType(ContentService.MimeType.JSON);
}

// Lihat fail google-apps-script.gs untuk kod doPost versi 5 penuh.`;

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
  initialSession,
  passwordConfigured,
}: AdminDashboardProps) {
  const [session, setSession] = useState<AdminSession | null>(initialSession);
  const authenticated = Boolean(session);
  const isSuperAdmin = session?.role === "admin";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [activeTab, setActiveTab] = useState<DashboardTab>("invites");
  const [origin, setOrigin] = useState("");
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [configured, setConfigured] = useState(true);
  const [mode, setMode] = useState<SheetsBackendMode>("unconfigured");
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [supportsInvites, setSupportsInvites] = useState(true);
  const [registrations, setRegistrations] = useState<RegistrationRecord[]>([]);
  const [affiliates, setAffiliates] = useState<PublicAffiliateSummary[]>([]);
  const [invites, setInvites] = useState<InviteRecord[]>([]);

  const [updatingRow, setUpdatingRow] = useState<number | null>(null);
  const [updatingCommissionRow, setUpdatingCommissionRow] = useState<number | null>(null);
  const [updatingAffRow, setUpdatingAffRow] = useState<number | null>(null);
  const [updatingInviteRow, setUpdatingInviteRow] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [affiliateFilter, setAffiliateFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedAffId, setCopiedAffId] = useState<string | null>(null);
  const [copiedInviteCode, setCopiedInviteCode] = useState<string | null>(null);

  // Selected affiliate for Commission Detail Modal
  const [selectedAffiliateId, setSelectedAffiliateId] = useState<string | null>(null);

  // Generate one-time invite form state
  const [inviteUplineId, setInviteUplineId] = useState<string>("DIRECT");
  const [invitePkgId, setInvitePkgId] = useState<string>(PACKAGES[0].id);
  const [inviteIncludeAddOn, setInviteIncludeAddOn] = useState<boolean>(false);
  const [inviteNote, setInviteNote] = useState<string>("");
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [inviteFormError, setInviteFormError] = useState<string | null>(null);
  const [latestInvite, setLatestInvite] = useState<InviteRecord | null>(null);

  // Add affiliate form state
  const [affName, setAffName] = useState("");
  const [affPhone, setAffPhone] = useState("");
  const [affEmail, setAffEmail] = useState("");
  const [affCode, setAffCode] = useState("");
  const [affPassword, setAffPassword] = useState("");
  const [addingAff, setAddingAff] = useState(false);
  const [affFormError, setAffFormError] = useState<string | null>(null);
  const [affFormSuccess, setAffFormSuccess] = useState<string | null>(null);

  // Reset affiliate password modal/inline state
  const [resetPwdAff, setResetPwdAff] = useState<PublicAffiliateSummary | null>(null);
  const [newAffPwd, setNewAffPwd] = useState("");
  const [savingPwd, setSavingPwd] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    if (!selectedAffiliateId && !resetPwdAff) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedAffiliateId(null);
        setResetPwdAff(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedAffiliateId, resetPwdAff]);

  const loadRegistrations = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    setActionError(null);

    try {
      const res = await fetch("/api/registrations", { cache: "no-store" });
      if (res.status === 401) {
        setSession(null);
        return;
      }

      const data = (await res.json()) as RegistrationsResponse;
      setConfigured(Boolean(data.configured));
      setMode(data.mode ?? "unconfigured");
      setSheetId(data.sheetId ?? null);
      setSupportsInvites(data.supportsInvites !== false);

      if (!res.ok) {
        setFetchError(data.error || "Gagal memuatkan data Google Sheets.");
        setRegistrations([]);
        setAffiliates([]);
        setInvites([]);
        return;
      }

      setRegistrations(data.registrations ?? []);
      setAffiliates(data.affiliates ?? []);
      setInvites(data.invites ?? []);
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
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const data = (await res.json()) as {
        authenticated?: boolean;
        session?: AdminSession;
        error?: string;
      };
      if (!res.ok || !data.authenticated || !data.session) {
        setLoginError(data.error || "Log masuk gagal.");
        return;
      }

      setPassword("");
      setSession(data.session);
    } catch {
      setLoginError("Ralat rangkaian semasa log masuk.");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    setSession(null);
    setRegistrations([]);
    setAffiliates([]);
    setInvites([]);
    setSelectedAffiliateId(null);
    setLatestInvite(null);
  };

  const handleCreateInvite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setInviteFormError(null);
    setActionError(null);
    setLatestInvite(null);
    setCreatingInvite(true);

    const selectedInvitePkg =
      PACKAGES.find((p) => p.id === invitePkgId) ?? PACKAGES[0];
    const resolvedPackageName = formatPackageLabel(
      selectedInvitePkg,
      inviteIncludeAddOn
    );

    try {
      const res = await fetch("/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uplineId: inviteUplineId,
          packageName: resolvedPackageName,
          note: inviteNote.trim() || undefined,
        }),
      });

      if (res.status === 401) {
        setSession(null);
        return;
      }

      const data = (await res.json()) as {
        ok?: boolean;
        invite?: InviteRecord;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.invite) {
        setInviteFormError(data.error || "Gagal menjana link pendaftaran.");
        return;
      }

      setInvites((prev) => [data.invite!, ...prev]);
      setLatestInvite(data.invite);
      setInviteNote("");
      setInviteIncludeAddOn(false);
    } catch {
      setInviteFormError("Ralat rangkaian semasa menjana link pendaftaran.");
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleRevokeInvite = async (invite: InviteRecord) => {
    setActionError(null);
    setUpdatingInviteRow(invite.rowNumber);
    const nextStatus = invite.status === "Revoked" ? "Unused" : "Revoked";

    try {
      const res = await fetch("/api/invites", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rowNumber: invite.rowNumber, status: nextStatus }),
      });

      if (res.status === 401) {
        setSession(null);
        return;
      }

      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setActionError(data.error || "Gagal mengemas kini status kod.");
        return;
      }

      setInvites((prev) =>
        prev.map((item) =>
          item.rowNumber === invite.rowNumber
            ? { ...item, status: nextStatus }
            : item
        )
      );
    } catch {
      setActionError("Ralat rangkaian semasa mengemas kini status kod.");
    } finally {
      setUpdatingInviteRow(null);
    }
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
        setSession(null);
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
        setSession(null);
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
          password: affPassword.trim() || undefined,
        }),
      });

      if (res.status === 401) {
        setSession(null);
        return;
      }

      const data = (await res.json()) as {
        ok?: boolean;
        affiliate?: PublicAffiliateSummary;
        initialPassword?: string;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.affiliate) {
        setAffFormError(data.error || "Gagal mendaftar affiliate baharu.");
        return;
      }

      setAffiliates((prev) => [data.affiliate!, ...prev]);
      setAffFormSuccess(
        `Affiliate "${data.affiliate.name}" berjaya didaftarkan! ID: ${data.affiliate.affiliateId} · Kata Laluan Portal: ${data.initialPassword}`
      );
      setAffName("");
      setAffPhone("");
      setAffEmail("");
      setAffCode("");
      setAffPassword("");
    } catch {
      setAffFormError("Ralat rangkaian semasa mendaftar affiliate.");
    } finally {
      setAddingAff(false);
    }
  };

  const handleToggleAffiliateStatus = async (affiliate: PublicAffiliateSummary) => {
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
        setSession(null);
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

  const handleSaveNewPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!resetPwdAff || !newAffPwd.trim()) return;
    setActionError(null);
    setActionSuccess(null);
    setSavingPwd(true);

    try {
      const res = await fetch("/api/affiliates", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rowNumber: resetPwdAff.rowNumber,
          newPassword: newAffPwd.trim(),
        }),
      });

      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setActionError(data.error || "Gagal menukar kata laluan affiliate.");
        return;
      }

      setActionSuccess(
        `Kata laluan untuk ${resetPwdAff.name} (${resetPwdAff.affiliateId}) berjaya dikemas kini.`
      );
      setResetPwdAff(null);
      setNewAffPwd("");
    } catch {
      setActionError("Ralat rangkaian semasa menukar kata laluan.");
    } finally {
      setSavingPwd(false);
    }
  };

  const getAffiliateLink = (affiliate: PublicAffiliateSummary) => {
    const base = origin || "";
    return `${base}/r/${encodeURIComponent(affiliate.referralToken)}`;
  };

  const getInviteLink = (code: string) => {
    const base = origin || "";
    return `${base}/j/${encodeURIComponent(code)}`;
  };

  const getAffiliateById = (affiliateId: string) => {
    return (
      affiliates.find(
        (a) => a.affiliateId.toUpperCase() === affiliateId.toUpperCase()
      ) ?? null
    );
  };

  const buildInviteWhatsAppUrl = (invite: InviteRecord): string | null => {
    const link = getInviteLink(invite.code);
    const msg =
      invite.uplineId === "DIRECT"
        ? `Hai, pembayaran anda untuk ${invite.packageName} telah disahkan!\n\nSila lengkapkan pendaftaran & aktifkan akaun affiliate anda di link sekali guna ini:\n${link}\n\nKod: ${invite.code}`
        : `Hai ${invite.uplineName} (${invite.uplineId}), bayaran resit client anda untuk ${invite.packageName} telah disahkan!\n\nSila hantar Link Pendaftaran Khas (sekali guna) ini kepada client anda:\n${link}\n\nKod: ${invite.code}${
            invite.note ? `\nNota: ${invite.note}` : ""
          }`;

    if (invite.uplineId === "DIRECT") {
      return `https://wa.me/?text=${encodeURIComponent(msg)}`;
    }

    const upline = getAffiliateById(invite.uplineId);
    const waTarget = upline ? formatWhatsAppTarget(upline.phone) : null;
    if (!waTarget) {
      return `https://wa.me/?text=${encodeURIComponent(msg)}`;
    }
    return `https://wa.me/${waTarget}?text=${encodeURIComponent(msg)}`;
  };

  const handleCopyAffiliateLink = async (affiliate: PublicAffiliateSummary) => {
    try {
      await navigator.clipboard.writeText(getAffiliateLink(affiliate));
      setCopiedAffId(affiliate.affiliateId);
      setTimeout(() => setCopiedAffId(null), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleCopyInviteLink = async (code: string) => {
    try {
      await navigator.clipboard.writeText(getInviteLink(code));
      setCopiedInviteCode(code);
      setTimeout(() => setCopiedInviteCode(null), 2000);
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

  const unusedInviteCount = useMemo(
    () => invites.filter((i) => i.status === "Unused").length,
    [invites]
  );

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
        item.affiliateName.toLowerCase().includes(q) ||
        item.packageName.toLowerCase().includes(q) ||
        item.ownAffiliateId.toLowerCase().includes(q)
      );
    });
  }, [registrations, searchQuery, statusFilter, affiliateFilter]);

  const todayCount = useMemo(() => {
    const todayPrefix = getTodayMalaysiaPrefix();
    return registrations.filter((item) => item.timestamp.startsWith(todayPrefix)).length;
  }, [registrations]);

  const activeAffiliates = useMemo(
    () => affiliates.filter((a) => a.status === "Active"),
    [affiliates]
  );

  const handleExportCsv = () => {
    if (filteredRegistrations.length === 0) return;

    const header = [
      "Tarikh & Masa",
      "Nama",
      "Email",
      "No Telefon",
      "Pakej",
      "Kod Daftar",
      "ID Affiliate Sendiri",
      "Upline ID",
      "Nama Upline",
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
        item.packageName,
        item.inviteCode,
        item.ownAffiliateId,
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

          <h1 className="admin-login-title">Log Masuk Admin &amp; Akaun</h1>
          <p className="admin-login-subtitle">
            Log masuk menggunakan email &amp; kata laluan Admin Utama (
            <code>nacozy696@gmail.com</code>) atau Akaun / Semak Duit (
            <code>account@ladynaco.com</code>).
          </p>

          {!passwordConfigured && (
            <div className="admin-alert admin-alert-warn">
              <strong>ADMIN_PASSWORD belum ditetapkan.</strong> Tambah{" "}
              <code>ADMIN_PASSWORD</code> dan <code>FINANCE_PASSWORD</code> dalam{" "}
              <code>.env</code> atau Vercel Environment Variables sebelum log masuk.
            </div>
          )}

          <form onSubmit={handleLogin} className="modal-form">
            <div className="form-group">
              <label htmlFor="admin-email" className="form-label">
                Email Admin / Akaun
              </label>
              <input
                id="admin-email"
                type="email"
                autoComplete="username"
                placeholder="Contoh: nacozy696@gmail.com atau account@ladynaco.com"
                className="form-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="admin-password" className="form-label">
                Kata Laluan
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
              ← Landing Page
            </Link>
            {" · "}
            <Link href="/affiliate" className="admin-back-link">
              Portal Affiliate →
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
            <span className="admin-pill">
              {isSuperAdmin ? "ADMIN UTAMA" : "AKAUN / SEMAK DUIT"}
            </span>
            {session?.email && (
              <span className="admin-user-email">{session.email}</span>
            )}
          </div>

          <div className="admin-nav-actions">
            <Link href="/" className="admin-ghost-btn">
              Landing Page
            </Link>
            <Link href="/affiliate" className="admin-ghost-btn">
              Portal Affiliate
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
            <span className="admin-stat-label">Link Daftar Aktif (Unused)</span>
            <strong className="admin-stat-value admin-stat-pending">
              {unusedInviteCount}
            </strong>
            <span className="admin-stat-sub">Jumlah dijana: {invites.length}</span>
          </div>

          <div className="admin-stat-card">
            <span className="admin-stat-label">Jumlah Client Berdaftar</span>
            <strong className="admin-stat-value">{registrations.length}</strong>
            <span className="admin-stat-sub">
              Hari ini: {todayCount} · Verified: {statusCounts.verified}
            </span>
          </div>

          <div className="admin-stat-card">
            <span className="admin-stat-label">Baki Komisen Belum Kredit</span>
            <strong className="admin-stat-value admin-stat-pending">
              RM{totalUnpaidCommission}
            </strong>
            <span className="admin-stat-sub">Level 1 · RM50 per client Verified</span>
          </div>

          <div className="admin-stat-card">
            <span className="admin-stat-label">Affiliate Aktif</span>
            <strong className="admin-stat-value">{activeAffiliates.length}</strong>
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

        {configured && mode === "apps-script" && !supportsInvites && (
          <div className="admin-alert admin-alert-warn" role="alert">
            <strong>Kemas kini Apps Script Diperlukan (Versi 5):</strong> Google Apps
            Script anda masih versi lama. Sila salin kod baharu daripada fail{" "}
            <code>google-apps-script.gs</code> ke Apps Script anda dan klik{" "}
            <strong>Deploy → Manage deployments → Edit → New version</strong> supaya
            tab <code>Invites</code> &amp; log masuk Affiliate berfungsi.
          </div>
        )}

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
                <h3>Pilihan A (Paling Mudah): Google Apps Script (Versi 5)</h3>
                <ol>
                  <li>Buka Google Sheet baharu.</li>
                  <li>
                    Klik <strong>Extensions → Apps Script</strong> dan tampal kod penuh
                    daripada <code>google-apps-script.gs</code>:
                  </li>
                </ol>
                <div className="admin-code-wrap">
                  <button
                    type="button"
                    className="admin-copy-btn"
                    onClick={handleCopySnippet}
                  >
                    {copiedScript ? "Disalin!" : "Salin Ringkasan"}
                  </button>
                  <pre className="admin-code-block">{APPS_SCRIPT_SNIPPET}</pre>
                </div>
                <ol start={3}>
                  <li>
                    Klik <strong>Deploy → New deployment → Web app</strong> (Execute as:{" "}
                    <em>Me</em>, Who has access: <em>Anyone</em>).
                  </li>
                  <li>
                    Salin Web App URL ke <code>GOOGLE_APPS_SCRIPT_URL</code>.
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
                    <code>GOOGLE_PRIVATE_KEY</code>.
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

        {actionSuccess && (
          <div className="admin-form-success" role="status">
            {actionSuccess}
          </div>
        )}

        <div className="admin-main-tabs" role="tablist" aria-label="Bahagian Dashboard">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "invites"}
            className={`admin-main-tab ${
              activeTab === "invites" ? "admin-main-tab-active" : ""
            }`}
            onClick={() => setActiveTab("invites")}
          >
            Jana Link Daftar ({unusedInviteCount} Aktif)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "clients"}
            className={`admin-main-tab ${
              activeTab === "clients" ? "admin-main-tab-active" : ""
            }`}
            onClick={() => setActiveTab("clients")}
          >
            Senarai Pendaftar Client ({registrations.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "affiliates"}
            className={`admin-main-tab ${
              activeTab === "affiliates" ? "admin-main-tab-active" : ""
            }`}
            onClick={() => setActiveTab("affiliates")}
          >
            Urus Affiliate &amp; Komisen ({affiliates.length})
          </button>
        </div>

        {activeTab === "invites" ? (
          <div className="admin-affiliate-layout">
            <section className="admin-table-card admin-aff-form-card">
              <div className="admin-table-toolbar">
                <div>
                  <h2 className="admin-table-title">
                    Jana Link Pendaftaran Sekali Guna
                  </h2>
                  <p className="admin-table-count">
                    Selepas Affiliate / Client menghantar resit &amp; Admin sahkan duit masuk,
                    jana link sekali guna di sini untuk dihantar kepada Affiliate / Client.
                    Bila client mendaftar guna link ini, mereka automatik jadi Verified &amp;
                    terus dapat ID + Link Affiliate sendiri.
                  </p>
                </div>
              </div>

              <form className="admin-aff-form" onSubmit={handleCreateInvite}>
                <div className="admin-aff-grid">
                  <div className="form-group">
                    <label htmlFor="inv-upline" className="form-label">
                      Upline / Affiliate Rujukan *
                    </label>
                    <select
                      id="inv-upline"
                      className="form-input"
                      value={inviteUplineId}
                      onChange={(e) => setInviteUplineId(e.target.value)}
                    >
                      <option value="DIRECT">Direct HQ (Tiada Affiliate Upline)</option>
                      {activeAffiliates.map((aff) => (
                        <option key={aff.affiliateId} value={aff.affiliateId}>
                          {aff.name} ({aff.affiliateId}) — {aff.phone}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label htmlFor="inv-package" className="form-label">
                      Pakej Yang Dibayar *
                    </label>
                    <select
                      id="inv-package"
                      className="form-input"
                      value={invitePkgId}
                      onChange={(e) => setInvitePkgId(e.target.value)}
                    >
                      {PACKAGES.map((pkg) => (
                        <option key={pkg.id} value={pkg.id}>
                          {pkg.name} ({pkg.priceLabel})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label htmlFor="inv-note" className="form-label">
                      Nota Resit / Nama Client (Opsyenal)
                    </label>
                    <input
                      id="inv-note"
                      type="text"
                      placeholder="Contoh: Siti - Resit Maybank 16/12"
                      className="form-input"
                      value={inviteNote}
                      onChange={(e) => setInviteNote(e.target.value)}
                    />
                  </div>
                </div>

                <label className="admin-addon-checkbox">
                  <input
                    type="checkbox"
                    checked={inviteIncludeAddOn}
                    onChange={(e) => setInviteIncludeAddOn(e.target.checked)}
                  />
                  <span>
                    Termasuk <strong>{ADDON_FACE_TO_FACE.name}</strong> (+
                    {ADDON_FACE_TO_FACE.priceLabel})
                  </span>
                </label>

                {inviteFormError && (
                  <p className="form-error" role="alert">
                    {inviteFormError}
                  </p>
                )}

                <div>
                  <button
                    type="submit"
                    className="admin-primary-btn admin-aff-submit"
                    disabled={creatingInvite}
                  >
                    {creatingInvite
                      ? "Menjana Link..."
                      : "+ Jana Link Pendaftaran Sekali Guna"}
                  </button>
                </div>

                {latestInvite && (
                  <div className="admin-invite-created">
                    <div className="admin-invite-created-top">
                      <span className="admin-status-badge admin-status-verified">
                        ✓ Link Berjaya Dijana
                      </span>
                      <span className="admin-aff-code">{latestInvite.code}</span>
                      <span className="admin-cell-muted">
                        Upline:{" "}
                        <strong>
                          {latestInvite.uplineId === "DIRECT"
                            ? "Direct HQ"
                            : `${latestInvite.uplineName} (${latestInvite.uplineId})`}
                        </strong>{" "}
                        · {latestInvite.packageName}
                      </span>
                    </div>
                    <div className="admin-invite-link-row">
                      <code className="admin-invite-url">
                        {getInviteLink(latestInvite.code)}
                      </code>
                      <button
                        type="button"
                        className="admin-action-btn admin-btn-reset"
                        onClick={() => handleCopyInviteLink(latestInvite.code)}
                      >
                        {copiedInviteCode === latestInvite.code
                          ? "✓ Disalin!"
                          : "Salin Link"}
                      </button>
                      {buildInviteWhatsAppUrl(latestInvite) && (
                        <a
                          href={buildInviteWhatsAppUrl(latestInvite)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="admin-wa-pill"
                        >
                          {latestInvite.uplineId === "DIRECT"
                            ? "Hantar Link via WhatsApp"
                            : `Hantar ke WS ${latestInvite.uplineName}`}
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </form>
            </section>

            <section className="admin-table-card">
              <div className="admin-table-toolbar">
                <div>
                  <h2 className="admin-table-title">
                    Sejarah Link / Kod Pendaftaran Sekali Guna
                  </h2>
                  <p className="admin-table-count">
                    Setiap kod hanya sah untuk 1 pendaftaran sahaja dan terus mati selepas digunakan.
                  </p>
                </div>
              </div>

              {loading ? (
                <div className="admin-empty-state">Memuatkan senarai kod jemputan...</div>
              ) : invites.length === 0 ? (
                <div className="admin-empty-state">
                  Belum ada link pendaftaran dijana lagi. Jana link pertama di atas selepas sahkan resit!
                </div>
              ) : (
                <div className="admin-table-scroll">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Tarikh Dijana</th>
                        <th>Kod</th>
                        <th>Upline</th>
                        <th>Pakej &amp; Nota</th>
                        <th>Status</th>
                        <th>Digunakan Oleh</th>
                        <th>Tindakan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invites.map((inv) => {
                        const waUrl = buildInviteWhatsAppUrl(inv);
                        const isBusy = updatingInviteRow === inv.rowNumber;
                        return (
                          <tr key={`${inv.rowNumber}-${inv.code}`}>
                            <td className="admin-cell-nowrap">{inv.timestamp || "-"}</td>
                            <td>
                              <span className="admin-aff-code">{inv.code}</span>
                            </td>
                            <td>
                              {inv.uplineId === "DIRECT" ? (
                                <span className="admin-aff-direct">Direct HQ</span>
                              ) : (
                                <div className="admin-aff-cell">
                                  <span className="admin-cell-strong">
                                    {inv.uplineName}
                                  </span>
                                  <span className="admin-aff-name">
                                    {inv.uplineId}
                                  </span>
                                </div>
                              )}
                            </td>
                            <td>
                              <div className="admin-aff-cell">
                                <span className="admin-cell-strong">
                                  {inv.packageName}
                                </span>
                                {inv.note && (
                                  <span className="admin-aff-name">{inv.note}</span>
                                )}
                              </div>
                            </td>
                            <td>
                              <span
                                className={`admin-status-badge ${
                                  inv.status === "Unused"
                                    ? "admin-status-pending"
                                    : inv.status === "Used"
                                    ? "admin-status-verified"
                                    : "admin-status-rejected"
                                }`}
                              >
                                {inv.status === "Unused"
                                  ? "Belum Guna"
                                  : inv.status === "Used"
                                  ? "✓ Digunakan"
                                  : "Dibatalkan"}
                              </span>
                            </td>
                            <td>
                              {inv.usedBy ? (
                                <div className="admin-aff-cell">
                                  <span className="admin-cell-strong">
                                    {inv.usedBy}
                                  </span>
                                  <span className="admin-aff-name">
                                    {inv.usedAt}
                                  </span>
                                </div>
                              ) : (
                                <span className="admin-cell-muted">-</span>
                              )}
                            </td>
                            <td>
                              <div className="admin-row-actions">
                                {inv.status === "Unused" && (
                                  <>
                                    <button
                                      type="button"
                                      className="admin-action-btn admin-btn-reset"
                                      onClick={() => handleCopyInviteLink(inv.code)}
                                    >
                                      {copiedInviteCode === inv.code
                                        ? "Disalin!"
                                        : "Salin Link"}
                                    </button>
                                    {waUrl && (
                                      <a
                                        href={waUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="admin-wa-pill"
                                      >
                                        Hantar WS
                                      </a>
                                    )}
                                    <button
                                      type="button"
                                      className="admin-action-btn admin-btn-reject"
                                      disabled={isBusy}
                                      onClick={() => handleRevokeInvite(inv)}
                                    >
                                      {isBusy ? "..." : "Batal"}
                                    </button>
                                  </>
                                )}
                                {inv.status === "Revoked" && (
                                  <button
                                    type="button"
                                    className="admin-action-btn admin-btn-reset"
                                    disabled={isBusy}
                                    onClick={() => handleRevokeInvite(inv)}
                                  >
                                    {isBusy ? "..." : "Aktifkan Semula"}
                                  </button>
                                )}
                                {inv.status === "Used" && (
                                  <span className="admin-cell-muted">Selesai</span>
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
          </div>
        ) : activeTab === "clients" ? (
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
                      className={`admin-filter-btn ${
                        statusFilter === tab.key ? "admin-filter-btn-active" : ""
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
                  <option value="ALL">Semua Upline Affiliate</option>
                  <option value="DIRECT">Direct (Tanpa Link)</option>
                  {affiliates.map((aff) => (
                    <option key={aff.affiliateId} value={aff.affiliateId}>
                      {aff.name} ({aff.affiliateId})
                    </option>
                  ))}
                </select>

                <input
                  type="search"
                  placeholder="Cari nama, pakej, ID, telefon..."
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
                      <th>Client &amp; ID Sendiri</th>
                      <th>Pakej</th>
                      <th>No Telefon</th>
                      <th>Upline (Level 1)</th>
                      <th>Status</th>
                      <th>Tindakan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRegistrations.map((item, idx) => {
                      const waTarget = formatWhatsAppTarget(item.phone);
                      const waFollowUp = waTarget
                        ? `https://wa.me/${waTarget}?text=${encodeURIComponent(
                            `Hai ${item.name}, terima kasih kerana menyertai Lady Naco!`
                          )}`
                        : null;
                      const isUpdating = updatingRow === item.rowNumber;

                      return (
                        <tr key={`${item.rowNumber}-${item.timestamp}-${item.phone}`}>
                          <td className="admin-cell-muted">{idx + 1}</td>
                          <td className="admin-cell-nowrap">{item.timestamp || "-"}</td>
                          <td>
                            <div className="admin-aff-cell">
                              <span className="admin-cell-strong">
                                {item.name || "-"}
                              </span>
                              {item.email && (
                                <a href={`mailto:${item.email}`} className="admin-link" style={{ fontSize: "0.78rem" }}>
                                  {item.email}
                                </a>
                              )}
                              {item.ownAffiliateId && item.ownAffiliateId !== "-" && (
                                <span className="admin-aff-name">
                                  ID Ahli: <strong>{item.ownAffiliateId}</strong>
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <div className="admin-aff-cell">
                              <span>{item.packageName || "-"}</span>
                              {item.inviteCode && item.inviteCode !== "-" && (
                                <span className="admin-aff-name">
                                  Kod: {item.inviteCode}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="admin-cell-nowrap">{item.phone || "-"}</td>
                          <td>
                            {item.affiliateId === "DIRECT" ? (
                              <span className="admin-aff-direct">Direct HQ</span>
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
            {isSuperAdmin && (
            <section className="admin-table-card admin-aff-form-card">
              <div className="admin-table-toolbar">
                <div>
                  <h2 className="admin-table-title">
                    Daftar Affiliate Pertama / Manual
                  </h2>
                  <p className="admin-table-count">
                    Ahli yang mendaftar guna link sekali guna automatik jadi Affiliate.
                    Gunakan borang ini untuk daftar leader/affiliate permulaan secara manual.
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
                      No Telefon WhatsApp *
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

                  <div className="form-group">
                    <label htmlFor="aff-pwd" className="form-label">
                      Kata Laluan Portal (Opsyenal — lalai: No Telefon)
                    </label>
                    <input
                      id="aff-pwd"
                      type="text"
                      placeholder="Kosongkan untuk guna No Telefon"
                      className="form-input"
                      value={affPassword}
                      onChange={(e) => setAffPassword(e.target.value)}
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
            )}

            <section className="admin-table-card">
              <div className="admin-table-toolbar">
                <div>
                  <h2 className="admin-table-title">Senarai Affiliate &amp; Komisen</h2>
                  <p className="admin-table-count">
                    Tekan pada <strong>Nama Affiliate</strong> untuk lihat senarai client Level 1,
                    jumlah komisen (RM50/Verified), baki, dan tandakan kredit.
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
                        const refLink = getAffiliateLink(aff);
                        const portalLink = `${origin}/affiliate`;
                        const waTarget = formatWhatsAppTarget(aff.phone);
                        const waSendLink = waTarget
                          ? `https://wa.me/${waTarget}?text=${encodeURIComponent(
                              `Hai ${aff.name}, ini maklumat Affiliate Lady Naco anda:\n\nID Affiliate: ${aff.affiliateId}\nLink Referral: ${refLink}\nPortal Login Affiliate: ${portalLink}\n\nKongsi link referral anda — bila prospek bayar, resit akan terus masuk ke WhatsApp anda.`
                            )}`
                          : null;
                        const isUpdatingAff = updatingAffRow === aff.rowNumber;

                        return (
                          <tr key={`${aff.rowNumber}-${aff.affiliateId}`}>
                            <td>
                              <div className="admin-aff-cell">
                                <span className="admin-aff-code">{aff.affiliateId}</span>
                                {aff.uplineId && aff.uplineId !== "DIRECT" && (
                                  <span className="admin-aff-name">
                                    Upline: {aff.uplineId}
                                  </span>
                                )}
                              </div>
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
                                  onClick={() => handleCopyAffiliateLink(aff)}
                                >
                                  {copiedAffId === aff.affiliateId
                                    ? "Disalin!"
                                    : "Salin Link"}
                                </button>
                              </div>
                            </td>
                            <td>
                              <span
                                className={`admin-status-badge ${
                                  aff.status === "Active"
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
                                {isSuperAdmin && (
                                  <>
                                    <button
                                      type="button"
                                      className="admin-action-btn admin-btn-reset"
                                      onClick={() => {
                                        setResetPwdAff(aff);
                                        setNewAffPwd("");
                                      }}
                                    >
                                      Reset Pwd
                                    </button>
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
                                  </>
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
          </div>
        )}
      </main>

      {resetPwdAff && (
        <div
          className="modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setResetPwdAff(null);
            }
          }}
        >
          <div className="modal-card" role="dialog" aria-modal="true">
            <div className="modal-header">
              <div>
                <h2 className="modal-title">Reset Kata Laluan Affiliate</h2>
                <p className="modal-subtitle">
                  Tetapkan kata laluan baharu untuk{" "}
                  <strong>
                    {resetPwdAff.name} ({resetPwdAff.affiliateId})
                  </strong>
                  .
                </p>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="Tutup"
                onClick={() => setResetPwdAff(null)}
              >
                ×
              </button>
            </div>

            <form className="modal-form" onSubmit={handleSaveNewPassword}>
              <div className="form-group">
                <label htmlFor="reset-aff-pwd" className="form-label">
                  Kata Laluan Baharu (min. 4 aksara)
                </label>
                <input
                  id="reset-aff-pwd"
                  type="text"
                  className="form-input"
                  placeholder="Masukkan kata laluan baharu..."
                  value={newAffPwd}
                  onChange={(e) => setNewAffPwd(e.target.value)}
                  required
                  minLength={4}
                />
              </div>
              <button
                type="submit"
                className="admin-primary-btn"
                disabled={savingPwd}
              >
                {savingPwd ? "Menyimpan..." : "Simpan Kata Laluan Baharu"}
              </button>
            </form>
          </div>
        </div>
      )}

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
                    {selectedAffiliate?.name ??
                      selectedAffiliateClients[0]?.affiliateName ??
                      selectedAffiliateId}
                  </h2>
                  <span className="admin-aff-code">{selectedAffiliateId}</span>
                </div>
                <p className="modal-subtitle">
                  {selectedAffiliate
                    ? `No Telefon: ${selectedAffiliate.phone || "-"} ${
                        selectedAffiliate.email
                          ? `· ${selectedAffiliate.email}`
                          : ""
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
                  {selectedAffiliateSummary.verified} Verified × RM
                  {COMMISSION_PER_VERIFIED_CLIENT}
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
                  {selectedAffiliateSummary.verified -
                    selectedAffiliateSummary.credited}{" "}
                  client belum dikreditkan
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
                      <th>Pakej</th>
                      <th>No Telefon</th>
                      <th>Status Client</th>
                      <th>Komisen RM50</th>
                      <th>Tindakan Kredit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedAffiliateClients.map((client, idx) => {
                      const isVerified = client.status === "Verified";
                      const isCredited =
                        isVerified && client.commissionStatus === "Credited";
                      const isBusy = updatingCommissionRow === client.rowNumber;
                      const waTarget = formatWhatsAppTarget(client.phone);

                      return (
                        <tr
                          key={`${client.rowNumber}-${client.timestamp}-${client.phone}`}
                        >
                          <td className="admin-cell-muted">{idx + 1}</td>
                          <td className="admin-cell-nowrap">
                            {client.timestamp || "-"}
                          </td>
                          <td className="admin-cell-strong">{client.name}</td>
                          <td>{client.packageName || "-"}</td>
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
                                  handleUpdateCommission(
                                    client.rowNumber,
                                    "Unpaid"
                                  )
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
                                  handleUpdateCommission(
                                    client.rowNumber,
                                    "Credited"
                                  )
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
