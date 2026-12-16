"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";

interface InviteInfo {
  code: string;
  uplineId: string;
  uplineName: string;
  packageName: string;
}

interface RegistrationSuccess {
  ownAffiliateId: string;
  referralToken: string;
  name: string;
  uplineId: string;
  uplineName: string;
  packageName: string;
}

export default function RegisterClient({
  initialCode,
}: {
  initialCode: string;
}) {
  const [codeInput, setCodeInput] = useState(initialCode);
  const [checkingCode, setCheckingCode] = useState(Boolean(initialCode));
  const [codeError, setCodeError] = useState<string | null>(null);
  const [invite, setInvite] = useState<InviteInfo | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [success, setSuccess] = useState<RegistrationSuccess | null>(null);
  const [origin, setOrigin] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
    // Clean any ?code=... query string from the browser address bar
    if (window.location.search) {
      window.history.replaceState(null, "", "/register");
    }
  }, []);

  const verifyCode = useCallback(async (rawCode: string) => {
    const clean = rawCode.trim().toUpperCase();
    if (!clean) {
      setCodeError("Sila masukkan kod pendaftaran anda.");
      setInvite(null);
      return;
    }

    setCheckingCode(true);
    setCodeError(null);
    setInvite(null);

    try {
      const res = await fetch(
        `/api/invites?code=${encodeURIComponent(clean)}`,
        { cache: "no-store" }
      );
      const data = (await res.json()) as {
        valid?: boolean;
        code?: string;
        uplineId?: string;
        uplineName?: string;
        packageName?: string;
        error?: string;
      };

      if (!res.ok || !data.valid || !data.code) {
        setCodeError(
          data.error ||
            "Kod pendaftaran tidak sah atau sudah digunakan. Sila hubungi Admin/Affiliate anda."
        );
        return;
      }

      setInvite({
        code: data.code,
        uplineId: data.uplineId ?? "DIRECT",
        uplineName: data.uplineName ?? "Direct HQ",
        packageName: data.packageName ?? "-",
      });
    } catch {
      setCodeError("Ralat rangkaian semasa menyemak kod. Sila cuba lagi.");
    } finally {
      setCheckingCode(false);
    }
  }, []);

  useEffect(() => {
    if (initialCode) {
      void verifyCode(initialCode);
    }
  }, [initialCode, verifyCode]);

  const handleCheckCodeSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void verifyCode(codeInput);
  };

  const handleRegisterSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!invite) return;

    setFormError(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();

    if (!trimmedName || !trimmedEmail || !trimmedPhone || !password.trim()) {
      setFormError("Sila lengkapkan semua ruangan bertanda *.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFormError("Sila masukkan alamat Email yang sah.");
      return;
    }

    if (trimmedPhone.replace(/\D/g, "").length < 9) {
      setFormError("Sila masukkan No Telefon WhatsApp yang sah.");
      return;
    }

    if (password.trim().length < 6) {
      setFormError("Kata laluan mestilah sekurang-kurangnya 6 aksara.");
      return;
    }

    if (password !== confirmPassword) {
      setFormError("Pengesahan kata laluan tidak sepadan.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: invite.code,
          name: trimmedName,
          email: trimmedEmail,
          phone: trimmedPhone,
          password: password.trim(),
        }),
      });

      const data = (await res.json()) as {
        saved?: boolean;
        ownAffiliateId?: string;
        referralToken?: string;
        uplineId?: string;
        uplineName?: string;
        packageName?: string;
        error?: string;
      };

      if (!res.ok || !data.saved || !data.ownAffiliateId) {
        setFormError(data.error || "Pendaftaran gagal. Sila cuba lagi.");
        return;
      }

      setSuccess({
        ownAffiliateId: data.ownAffiliateId,
        referralToken: data.referralToken ?? "",
        name: trimmedName,
        uplineId: data.uplineId ?? invite.uplineId,
        uplineName: data.uplineName ?? invite.uplineName,
        packageName: data.packageName ?? invite.packageName,
      });
    } catch {
      setFormError("Ralat rangkaian semasa mendaftar. Sila cuba lagi.");
    } finally {
      setSubmitting(false);
    }
  };

  const myReferralLink = success
    ? `${origin}/r/${encodeURIComponent(success.referralToken)}`
    : "";

  const handleCopyMyLink = async () => {
    if (!myReferralLink) return;
    try {
      await navigator.clipboard.writeText(myReferralLink);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard errors
    }
  };

  return (
    <div className="admin-login-shell">
      <div className="register-card">
        <div className="admin-login-brand">
          <Link href="/" className="navbar-brand">
            <span className="navbar-badge">LADY NACO</span>
          </Link>
          <span className="admin-pill">PENDAFTARAN KHAS</span>
        </div>

        {success ? (
          <div className="reg-success-wrap">
            <div className="reg-success-badge">✓ PENDAFTARAN BERJAYA</div>
            <h1 className="admin-login-title">
              Tahniah, {success.name}!
            </h1>
            <p className="admin-login-subtitle">
              Akaun keahlian &amp; <strong>Affiliate Lady Naco</strong> anda kini
              aktif! Kongsi link referral anda di bawah untuk terima resit prospek
              dan jana komisen <strong>RM50</strong> bagi setiap ahli baharu.
            </p>

            <div className="reg-info-summary">
              <div className="reg-info-row">
                <span>Pakej</span>
                <strong>{success.packageName}</strong>
              </div>
              <div className="reg-info-row">
                <span>Upline / Rujukan</span>
                <strong>
                  {success.uplineId === "DIRECT"
                    ? "Direct HQ"
                    : `${success.uplineName} (${success.uplineId})`}
                </strong>
              </div>
              <div className="reg-info-row">
                <span>Affiliate ID Anda</span>
                <strong className="admin-aff-code">
                  {success.ownAffiliateId}
                </strong>
              </div>
            </div>

            <div className="reg-ref-box">
              <span className="form-label">Link Referral Anda:</span>
              <code className="reg-ref-url">{myReferralLink}</code>
              <div className="reg-ref-actions">
                <button
                  type="button"
                  className="admin-primary-btn"
                  onClick={handleCopyMyLink}
                >
                  {copiedLink ? "✓ Link Disalin!" : "Salin Link Referral"}
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Jom sertai Lady Naco melalui link saya:\n${myReferralLink}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="submit-whatsapp-btn"
                >
                  Kongsi ke WhatsApp
                </a>
              </div>
            </div>

            <Link href="/affiliate" className="reg-portal-btn">
              Masuk Portal Affiliate Anda →
            </Link>
          </div>
        ) : (
          <>
            <h1 className="admin-login-title">Daftar Keahlian Lady Naco</h1>
            <p className="admin-login-subtitle">
              Pendaftaran hanya dibuka menggunakan{" "}
              <strong>Link / Kod Sekali Guna</strong> daripada Admin atau
              Affiliate selepas resit pembayaran disahkan.
            </p>

            {checkingCode ? (
              <div className="admin-alert admin-alert-warn">
                Menyemak kesahihan kod pendaftaran anda...
              </div>
            ) : !invite ? (
              <>
                {codeError && (
                  <div className="admin-alert admin-alert-error" role="alert">
                    {codeError}
                  </div>
                )}

                <form
                  onSubmit={handleCheckCodeSubmit}
                  className="modal-form"
                  style={{ marginTop: 12 }}
                >
                  <div className="form-group">
                    <label htmlFor="invite-code" className="form-label">
                      Kod Pendaftaran Khas
                    </label>
                    <input
                      id="invite-code"
                      type="text"
                      placeholder="Contoh: LN-8K4M9P"
                      className="form-input"
                      value={codeInput}
                      onChange={(e) =>
                        setCodeInput(e.target.value.toUpperCase())
                      }
                      required
                    />
                  </div>
                  <button type="submit" className="admin-primary-btn">
                    Semak Kod Pendaftaran
                  </button>
                </form>

                <div className="reg-unpaid-note">
                  Belum buat pembayaran atau belum dapat kod?{" "}
                  <Link href="/#pakej" className="admin-link">
                    Pilih Pakej &amp; Hantar Resit di sini →
                  </Link>
                </div>
              </>
            ) : (
              <>
                <div className="reg-verified-invite">
                  <div className="reg-verified-invite-top">
                    <span className="admin-status-badge admin-status-verified">
                      ✓ Kod Sah
                    </span>
                    <strong className="admin-aff-code">{invite.code}</strong>
                  </div>
                  <div className="reg-verified-meta">
                    <div>
                      <span>Pakej:</span> <strong>{invite.packageName}</strong>
                    </div>
                    <div>
                      <span>Upline:</span>{" "}
                      <strong>
                        {invite.uplineId === "DIRECT"
                          ? "Direct HQ"
                          : `${invite.uplineName} (${invite.uplineId})`}
                      </strong>
                    </div>
                  </div>
                </div>

                <form
                  onSubmit={handleRegisterSubmit}
                  className="modal-form"
                  noValidate
                >
                  <div className="form-group">
                    <label htmlFor="reg-name" className="form-label">
                      Nama Penuh *
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      autoComplete="name"
                      placeholder="Contoh: Ahmad Ali"
                      className="form-input"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="reg-email" className="form-label">
                      Email *
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      autoComplete="email"
                      placeholder="Contoh: ahmad@email.com"
                      className="form-input"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="reg-phone" className="form-label">
                      No Telefon WhatsApp *
                    </label>
                    <input
                      id="reg-phone"
                      type="tel"
                      autoComplete="tel"
                      placeholder="Contoh: 0123456789"
                      className="form-input"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      required
                    />
                    <span className="reg-field-hint">
                      Nombor ini digunakan supaya prospek bawah link affiliate
                      anda boleh hantar resit terus ke WhatsApp anda.
                    </span>
                  </div>

                  <div className="form-group">
                    <label htmlFor="reg-password" className="form-label">
                      Kata Laluan Portal Affiliate * (min. 6 aksara)
                    </label>
                    <input
                      id="reg-password"
                      type="password"
                      autoComplete="new-password"
                      placeholder="Cipta kata laluan anda..."
                      className="form-input"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="reg-confirm-password" className="form-label">
                      Sahkan Kata Laluan *
                    </label>
                    <input
                      id="reg-confirm-password"
                      type="password"
                      autoComplete="new-password"
                      placeholder="Masukkan semula kata laluan..."
                      className="form-input"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                    />
                  </div>

                  {formError && (
                    <p className="form-error" role="alert">
                      {formError}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="admin-primary-btn"
                    disabled={submitting}
                  >
                    {submitting
                      ? "Mengaktifkan Akaun & Link Affiliate..."
                      : "Lengkapkan Pendaftaran & Aktifkan Link"}
                  </button>
                </form>
              </>
            )}

            <div className="admin-login-footer">
              <Link href="/" className="admin-back-link">
                ← Kembali ke Landing Page
              </Link>
              {" · "}
              <Link href="/affiliate" className="admin-back-link">
                Sudah ada akaun? Login Affiliate
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
