"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";

const ADMIN_WHATSAPP_NUMBER = "60104282163";
const REF_STORAGE_KEY = "ladynaco_affiliate_ref";

interface FormState {
  name: string;
  email: string;
  phone: string;
}

interface AffiliateRefInfo {
  affiliateId: string;
  name: string | null;
}

const INITIAL_FORM: FormState = {
  name: "",
  email: "",
  phone: "",
};

function buildWhatsAppUrl(
  form: FormState,
  affiliate: AffiliateRefInfo | null
): string {
  const lines = [
    "Hai Admin Lady Naco, saya ingin mendaftar.",
    "",
    `Nama: ${form.name.trim()}`,
    `Email: ${form.email.trim()}`,
    `No Telefon: ${form.phone.trim()}`,
  ];

  if (affiliate?.affiliateId) {
    lines.push(
      affiliate.name
        ? `Affiliate: ${affiliate.name} (${affiliate.affiliateId})`
        : `Kod Affiliate: ${affiliate.affiliateId}`
    );
  }

  return `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(
    lines.join("\n")
  )}`;
}

export default function RegistrationNav() {
  const [isOpen, setIsOpen] = useState(false);
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [error, setError] = useState<string | null>(null);
  const [submittedUrl, setSubmittedUrl] = useState<string | null>(null);
  const [saveNote, setSaveNote] = useState<string | null>(null);
  const [affiliateRef, setAffiliateRef] = useState<AffiliateRefInfo | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlRef = (params.get("ref") || params.get("affiliate") || "")
      .trim()
      .toUpperCase();

    let activeRef = urlRef;
    if (urlRef) {
      try {
        window.sessionStorage.setItem(REF_STORAGE_KEY, urlRef);
      } catch {
        // Ignore storage errors in private mode
      }
    } else {
      try {
        activeRef = (window.sessionStorage.getItem(REF_STORAGE_KEY) || "")
          .trim()
          .toUpperCase();
      } catch {
        activeRef = "";
      }
    }

    if (!activeRef) return;

    setAffiliateRef({ affiliateId: activeRef, name: null });

    let cancelled = false;
    void fetch(`/api/affiliates?ref=${encodeURIComponent(activeRef)}`, {
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((data: { found?: boolean; affiliateId?: string; name?: string }) => {
        if (cancelled) return;
        if (data.found && data.affiliateId) {
          setAffiliateRef({
            affiliateId: data.affiliateId,
            name: data.name ?? null,
          });
        } else if (!urlRef) {
          // Clear stale unverified ref from sessionStorage if it wasn't passed in current URL
          setAffiliateRef(null);
        }
      })
      .catch(() => {
        // Keep activeRef code even if lookup fails offline
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    nameInputRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const openModal = () => {
    setError(null);
    setSubmittedUrl(null);
    setSaveNote(null);
    setIsOpen(true);
  };

  const closeModal = () => {
    setIsOpen(false);
    setError(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedName = form.name.trim();
    const trimmedEmail = form.email.trim();
    const trimmedPhone = form.phone.trim();

    if (!trimmedName || !trimmedEmail || !trimmedPhone) {
      setError("Sila lengkapkan Nama, Email, dan No Telefon anda.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Sila masukkan alamat Email yang sah.");
      return;
    }

    const digitsOnly = trimmedPhone.replace(/\D/g, "");
    if (digitsOnly.length < 9) {
      setError("Sila masukkan No Telefon yang sah.");
      return;
    }

    setError(null);
    setSaveNote("Merekodkan pendaftaran & membuka WhatsApp Admin...");

    const payload = {
      name: trimmedName,
      email: trimmedEmail,
      phone: trimmedPhone,
      affiliateId: affiliateRef?.affiliateId,
    };

    const whatsappUrl = buildWhatsAppUrl(payload, affiliateRef);
    setSubmittedUrl(whatsappUrl);

    // Open WhatsApp synchronously inside the submit gesture so mobile/desktop browsers don't block it.
    window.open(whatsappUrl, "_blank", "noopener,noreferrer");

    void fetch("/api/registrations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    })
      .then(async (res) => {
        if (res.ok) {
          setSaveNote(
            "Pendaftaran telah direkodkan. Sila teruskan di WhatsApp Admin."
          );
          setForm(INITIAL_FORM);
        } else {
          setSaveNote("Membuka WhatsApp Admin...");
        }
      })
      .catch(() => {
        setSaveNote("Membuka WhatsApp Admin...");
      });
  };

  return (
    <>
      <header className="navbar">
        <div className="navbar-inner">
          <a href="#" className="navbar-brand">
            <span className="navbar-badge">LADY NACO</span>
          </a>

          <div className="navbar-actions">
            <Link href="/admin" className="navbar-login">
              Login
            </Link>
            <button type="button" className="navbar-cta" onClick={openModal}>
              Daftar Sekarang !
            </button>
          </div>
        </div>
      </header>

      {isOpen && (
        <div
          className="modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeModal();
            }
          }}
        >
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="register-modal-title"
          >
            <div className="modal-header">
              <div>
                <h2 id="register-modal-title" className="modal-title">
                  Daftar Sekarang
                </h2>
                <p className="modal-subtitle">
                  Isi maklumat anda dan terus berhubung dengan Admin melalui WhatsApp.
                </p>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="Tutup borang pendaftaran"
                onClick={closeModal}
              >
                ×
              </button>
            </div>

            {affiliateRef && (
              <div className="modal-ref-banner">
                Rujukan Affiliate:{" "}
                <strong>
                  {affiliateRef.name
                    ? `${affiliateRef.name} (${affiliateRef.affiliateId})`
                    : affiliateRef.affiliateId}
                </strong>
              </div>
            )}

            <form className="modal-form" onSubmit={handleSubmit} noValidate>
              <div className="form-group">
                <label htmlFor="reg-name" className="form-label">
                  Nama
                </label>
                <input
                  ref={nameInputRef}
                  id="reg-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  placeholder="Contoh: Ahmad Ali"
                  className="form-input"
                  value={form.name}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, name: e.target.value }))
                  }
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="reg-email" className="form-label">
                  Email
                </label>
                <input
                  id="reg-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="Contoh: ahmad@email.com"
                  className="form-input"
                  value={form.email}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, email: e.target.value }))
                  }
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="reg-phone" className="form-label">
                  No Telefon
                </label>
                <input
                  id="reg-phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  placeholder="Contoh: 0123456789"
                  className="form-input"
                  value={form.phone}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, phone: e.target.value }))
                  }
                  required
                />
              </div>

              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}

              <button type="submit" className="submit-whatsapp-btn">
                <svg
                  className="whatsapp-icon"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.46 1.34 4.96L2 22l5.26-1.38a9.86 9.86 0 0 0 4.78 1.22h.01c5.46 0 9.91-4.45 9.91-9.91A9.85 9.85 0 0 0 12.04 2Zm5.76 14.07c-.24.68-1.42 1.3-1.96 1.38-.5.08-1.15.11-1.85-.11-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07 0-1.46.77-2.18 1.04-2.48.27-.3.59-.38.79-.38.2 0 .4 0 .57.01.18.01.43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.33.02.53-.1.2-.15.33-.3.51-.15.18-.32.4-.45.54-.15.15-.3.31-.13.61.18.3.78 1.29 1.68 2.09 1.15 1.03 2.13 1.35 2.43 1.5.3.15.48.13.66-.08.18-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.34.08.12.08.7-.16 1.38Z" />
                </svg>
                Hantar &amp; WhatsApp Admin
              </button>

              {submittedUrl && (
                <p className="form-success">
                  {saveNote ?? "Membuka WhatsApp Admin..."}{" "}
                  <a
                    href={submittedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="form-success-link"
                  >
                    Klik di sini jika tidak terbuka automatik
                  </a>
                </p>
              )}
            </form>
          </div>
        </div>
      )}
    </>
  );
}
