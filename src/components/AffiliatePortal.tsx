"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import type { PublicAffiliateSummary } from "@/lib/google-sheets";
import {
  ADMIN_WHATSAPP_NUMBER,
  COMMISSION_PER_VERIFIED_CLIENT,
  formatWhatsAppTarget,
} from "@/lib/packages";

interface DownlineClient {
  timestamp: string;
  name: string;
  phone: string;
  packageName: string;
  status: string;
  commissionStatus: string;
  ownAffiliateId: string;
}

interface AffiliateMeResponse {
  affiliate: PublicAffiliateSummary;
  summary: {
    totalClients: number;
    verifiedClients: number;
    creditedClients: number;
    commissionPerClient: number;
    totalCommission: number;
    creditedCommission: number;
    balanceCommission: number;
  };
  clients: DownlineClient[];
  error?: string;
}

export default function AffiliatePortal({
  initialAuthenticated,
}: {
  initialAuthenticated: boolean;
}) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [profile, setProfile] = useState<PublicAffiliateSummary | null>(null);
  const [summary, setSummary] = useState<AffiliateMeResponse["summary"] | null>(
    null
  );
  const [clients, setClients] = useState<DownlineClient[]>([]);
  const [origin, setOrigin] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const loadPortalData = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const res = await fetch("/api/affiliate/me", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setAuthenticated(false);
        setProfile(null);
        return;
      }
      const data = (await res.json()) as AffiliateMeResponse;
      if (!res.ok) {
        setFetchError(data.error || "Gagal memuatkan data portal affiliate.");
        return;
      }
      setProfile(data.affiliate);
      setSummary(data.summary);
      setClients(data.clients ?? []);
    } catch {
      setFetchError("Ralat rangkaian semasa memuatkan data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authenticated) {
      void loadPortalData();
    }
  }, [authenticated, loadPortalData]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoginError(null);
    setLoggingIn(true);

    try {
      const res = await fetch("/api/affiliate/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
        }),
      });

      const data = (await res.json()) as {
        authenticated?: boolean;
        error?: string;
      };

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
    await fetch("/api/affiliate/logout", { method: "POST" });
    setAuthenticated(false);
    setProfile(null);
    setSummary(null);
    setClients([]);
  };

  const referralLink = profile
    ? `${origin}/r/${encodeURIComponent(profile.referralToken)}`
    : "";

  const handleCopyLink = async () => {
    if (!referralLink) return;
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard errors
    }
  };

  const adminNotifyUrl = profile
    ? `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(
        `Hai Admin Lady Naco,\n\nSaya Affiliate ${profile.name} (${profile.affiliateId}).\nClient saya baru buat bayaran & hantar resit kepada saya.\nMohon semak bayaran & jana Link Pendaftaran Khas di bawah ID saya (${profile.affiliateId}).\n\n(Saya lampirkan resit client di sini)`
      )}`
    : "#";

  const shareReferralUrl = profile
    ? `https://wa.me/?text=${encodeURIComponent(
        `Jom sertai Lady Naco melalui link rujukan saya:\n${referralLink}`
      )}`
    : "#";

  if (!authenticated) {
    return (
      <div className="admin-login-shell">
        <div className="admin-login-card">
          <div className="admin-login-brand">
            <Link href="/" className="navbar-brand">
              <span className="navbar-badge">LADY NACO</span>
            </Link>
            <span className="admin-pill">AFFILIATE</span>
          </div>

          <h1 className="admin-login-title">Log Masuk Portal Affiliate</h1>
          <p className="admin-login-subtitle">
            Semak link referral anda, senarai client Level 1, dan status komisen
            RM{COMMISSION_PER_VERIFIED_CLIENT} setiap ahli disahkan.
          </p>

          <form onSubmit={handleLogin} className="modal-form">
            <div className="form-group">
              <label htmlFor="aff-login-id" className="form-label">
                Email, Affiliate ID, atau No Telefon
              </label>
              <input
                id="aff-login-id"
                type="text"
                autoComplete="username"
                placeholder="Contoh: fgc070712@gmail.com, LN001, atau 019..."
                className="form-input"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="aff-login-pwd" className="form-label">
                Kata Laluan
              </label>
              <input
                id="aff-login-pwd"
                type="password"
                autoComplete="current-password"
                placeholder="Masukkan kata laluan..."
                className="form-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <span className="reg-field-hint">
                Jika akaun anda didaftarkan terus oleh Admin tanpa kata laluan khas,
                gunakan No Telefon anda sebagai kata laluan.
              </span>
            </div>

            {loginError && (
              <p className="form-error" role="alert">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              className="admin-primary-btn"
              disabled={loggingIn}
            >
              {loggingIn ? "Mengesahkan..." : "Masuk Portal Affiliate"}
            </button>
          </form>

          <div className="admin-login-footer">
            <Link href="/" className="admin-back-link">
              ← Landing Page
            </Link>
            {" · "}
            <Link href="/register" className="admin-back-link">
              Daftar Guna Kod
            </Link>
            {" · "}
            <Link href="/admin" className="admin-back-link">
              Login Admin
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
            <span className="admin-pill">PORTAL AFFILIATE</span>
          </div>

          <div className="admin-nav-actions">
            <Link href="/" className="admin-ghost-btn">
              Landing Page
            </Link>
            <button
              type="button"
              className="admin-ghost-btn"
              onClick={loadPortalData}
              disabled={loading}
            >
              {loading ? "Memuat..." : "Muat Semula"}
            </button>
            <button
              type="button"
              className="admin-logout-btn"
              onClick={handleLogout}
            >
              Log Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="admin-main">
        {fetchError && (
          <div className="admin-alert admin-alert-error" role="alert">
            {fetchError}
          </div>
        )}

        {profile && (
          <section className="aff-hero-card">
            <div className="aff-hero-top">
              <div>
                <div className="aff-hero-title-row">
                  <h1 className="aff-hero-name">{profile.name}</h1>
                  <span className="admin-aff-code">{profile.affiliateId}</span>
                  <span className="admin-status-badge admin-status-verified">
                    {profile.status}
                  </span>
                </div>
                <p className="aff-hero-sub">
                  WhatsApp Penerima Resit: <strong>{profile.phone}</strong>
                  {profile.email ? ` · ${profile.email}` : ""}
                </p>
              </div>
              <a
                href={adminNotifyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="aff-notify-admin-btn"
              >
                Hantar Resit Client ke Admin (WS)
              </a>
            </div>

            <div className="aff-link-box">
              <span className="form-label">
                Link Referral Anda (kongsi kepada prospek):
              </span>
              <div className="aff-link-row">
                <code className="aff-link-code">{referralLink}</code>
                <button
                  type="button"
                  className="admin-primary-btn aff-copy-btn"
                  onClick={handleCopyLink}
                >
                  {copiedLink ? "✓ Disalin!" : "Salin Link"}
                </button>
                <a
                  href={shareReferralUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="admin-wa-pill aff-wa-share"
                >
                  Kongsi WhatsApp
                </a>
              </div>
              <p className="aff-flow-tip">
                <strong>Aliran Kerja:</strong> 1) Kongsi link di atas → 2) Prospek
                pilih pakej, bayar &amp; hantar resit ke WhatsApp anda (
                {profile.phone}) → 3) Klik{" "}
                <em>&ldquo;Hantar Resit Client ke Admin&rdquo;</em> untuk semakan →
                4) Hantar Link Daftar Khas daripada Admin kepada prospek → 5)
                Komisen <strong>RM{COMMISSION_PER_VERIFIED_CLIENT}</strong> terus
                direkodkan!
              </p>
            </div>
          </section>
        )}

        <section className="admin-stats-grid">
          <div className="admin-stat-card">
            <span className="admin-stat-label">Jumlah Client (Level 1)</span>
            <strong className="admin-stat-value">
              {summary?.totalClients ?? 0}
            </strong>
            <span className="admin-stat-sub">
              Disahkan: {summary?.verifiedClients ?? 0} orang
            </span>
          </div>

          <div className="admin-stat-card">
            <span className="admin-stat-label">Total Komisen Layak</span>
            <strong className="admin-stat-value">
              RM{summary?.totalCommission ?? 0}
            </strong>
            <span className="admin-stat-sub">
              RM{COMMISSION_PER_VERIFIED_CLIENT} × {summary?.verifiedClients ?? 0}{" "}
              client Verified
            </span>
          </div>

          <div className="admin-stat-card">
            <span className="admin-stat-label">Sudah Dikreditkan</span>
            <strong className="admin-stat-value admin-stat-verified">
              RM{summary?.creditedCommission ?? 0}
            </strong>
            <span className="admin-stat-sub">
              {summary?.creditedClients ?? 0} client selesai bayar
            </span>
          </div>

          <div className="admin-stat-card">
            <span className="admin-stat-label">Baki Belum Kredit</span>
            <strong className="admin-stat-value admin-stat-pending">
              RM{summary?.balanceCommission ?? 0}
            </strong>
            <span className="admin-stat-sub">Menunggu kredit daripada Admin</span>
          </div>
        </section>

        <section className="admin-table-card">
          <div className="admin-table-toolbar">
            <div>
              <h2 className="admin-table-title">
                Senarai Client Bawah Anda (Level 1)
              </h2>
              <p className="admin-table-count">
                Komisen RM{COMMISSION_PER_VERIFIED_CLIENT} bagi setiap client
                Verified di bawah link anda.
              </p>
            </div>
          </div>

          {loading ? (
            <div className="admin-empty-state">Memuatkan senarai client...</div>
          ) : clients.length === 0 ? (
            <div className="admin-empty-state">
              Belum ada client mendaftar di bawah link anda lagi. Kongsi link
              referral anda di atas untuk mula menjana komisen!
            </div>
          ) : (
            <div className="admin-table-scroll">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Tarikh &amp; Masa</th>
                    <th>Nama Client</th>
                    <th>Pakej</th>
                    <th>No Telefon</th>
                    <th>Status</th>
                    <th>Komisen (RM{COMMISSION_PER_VERIFIED_CLIENT})</th>
                  </tr>
                </thead>
                <tbody>
                  {clients.map((client, idx) => {
                    const waTarget = formatWhatsAppTarget(client.phone);
                    const isVerified = client.status === "Verified";
                    const isCredited =
                      isVerified && client.commissionStatus === "Credited";

                    return (
                      <tr key={`${idx}-${client.timestamp}-${client.phone}`}>
                        <td className="admin-cell-muted">{idx + 1}</td>
                        <td className="admin-cell-nowrap">
                          {client.timestamp || "-"}
                        </td>
                        <td className="admin-cell-strong">
                          <div>{client.name}</div>
                          {client.ownAffiliateId &&
                            client.ownAffiliateId !== "-" && (
                              <span className="admin-aff-name">
                                ID Ahli: {client.ownAffiliateId}
                              </span>
                            )}
                        </td>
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
                              Belum Layak
                            </span>
                          ) : isCredited ? (
                            <span className="admin-status-badge admin-status-verified">
                              ✓ Sudah Kredit RM{COMMISSION_PER_VERIFIED_CLIENT}
                            </span>
                          ) : (
                            <span className="admin-status-badge admin-status-pending">
                              Belum Kredit RM{COMMISSION_PER_VERIFIED_CLIENT}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
