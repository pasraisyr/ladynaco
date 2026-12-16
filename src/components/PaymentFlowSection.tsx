"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import {
  ADDON_FACE_TO_FACE,
  ADMIN_WHATSAPP_NUMBER,
  PACKAGES,
  PAYMENT_INFO,
  formatPackageLabel,
  formatRM,
  type PackageOption,
} from "@/lib/packages";

export interface VerifiedAffiliateRef {
  affiliateId: string;
  name: string;
  whatsappNumber: string | null;
}

function buildReceiptWhatsAppUrl(
  pkg: PackageOption,
  includeAddOn: boolean,
  buyerName: string,
  affiliate: VerifiedAffiliateRef | null
): { url: string; targetLabel: string; isAffiliateTarget: boolean } {
  const isAffiliateTarget = Boolean(affiliate?.whatsappNumber);
  const targetPhone = isAffiliateTarget
    ? affiliate!.whatsappNumber!
    : ADMIN_WHATSAPP_NUMBER;
  const targetLabel = isAffiliateTarget
    ? `${affiliate!.name} (${affiliate!.affiliateId})`
    : "Admin Lady Naco";

  const totalAmount = pkg.price + (includeAddOn ? ADDON_FACE_TO_FACE.price : 0);

  const greeting = isAffiliateTarget
    ? `Hai ${affiliate!.name}, saya telah membuat pembayaran untuk pakej Lady Naco melalui link rujukan anda.`
    : "Hai Admin Lady Naco, saya telah membuat pembayaran untuk menyertai Lady Naco.";

  const lines = [
    greeting,
    "",
    `Pakej Dipilih: ${pkg.name} (${pkg.priceLabel})`,
  ];

  if (includeAddOn) {
    lines.push(
      `Add-On: ${ADDON_FACE_TO_FACE.name} (+${ADDON_FACE_TO_FACE.priceLabel})`
    );
  }

  lines.push(`Jumlah Bayaran: ${formatRM(totalAmount)}`);

  if (buyerName.trim()) {
    lines.push(`Nama: ${buyerName.trim()}`);
  }

  if (affiliate?.affiliateId) {
    lines.push(`Rujukan Affiliate: ${affiliate.name} (${affiliate.affiliateId})`);
  }

  lines.push(
    "",
    "Saya lampirkan resit pembayaran di sini untuk semakan bersama Admin & mendapatkan Link Pendaftaran Khas. Terima kasih!"
  );

  return {
    url: `https://wa.me/${targetPhone}?text=${encodeURIComponent(
      lines.join("\n")
    )}`,
    targetLabel,
    isAffiliateTarget,
  };
}

export default function PaymentFlowSection({
  initialAffiliate,
}: {
  initialAffiliate: VerifiedAffiliateRef | null;
}) {
  const [selectedPkgId, setSelectedPkgId] = useState<string>(PACKAGES[0].id);
  const [includeAddOn, setIncludeAddOn] = useState(false);
  const [buyerName, setBuyerName] = useState("");
  const [copiedAcc, setCopiedAcc] = useState(false);

  const selectedPkg =
    PACKAGES.find((p) => p.id === selectedPkgId) ?? PACKAGES[0];
  const totalAmount =
    selectedPkg.price + (includeAddOn ? ADDON_FACE_TO_FACE.price : 0);

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText(PAYMENT_INFO.accountNumberRaw);
      setCopiedAcc(true);
      setTimeout(() => setCopiedAcc(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  const receiptAction = buildReceiptWhatsAppUrl(
    selectedPkg,
    includeAddOn,
    buyerName,
    initialAffiliate
  );

  return (
    <section id="pakej" className="pay-section">
      <div className="pay-container">
        <div className="pay-header">
          <span className="pay-eyebrow">LANGKAH PENYERTAAN LADY NACO</span>
          <h2 className="pay-title">Pilih Pakej, Bayar &amp; Hantar Resit</h2>
          <p className="pay-subtitle">
            Ikuti 3 langkah mudah di bawah. Selepas resit pembayaran disahkan oleh
            Admin, anda akan menerima <strong>Link Pendaftaran Khas</strong> dan
            terus mendapat <strong>Link Affiliate anda sendiri</strong> (komisen
            RM50 setiap ahli).
          </p>
        </div>

        <div className="pay-steps-bar">
          <div className="pay-step-pill">
            <span className="pay-step-num">1</span>
            <span>Pilih Pakej &amp; Bayar</span>
          </div>
          <div className="pay-step-pill">
            <span className="pay-step-num">2</span>
            <span>
              Hantar Resit ke WS{" "}
              {receiptAction.isAffiliateTarget ? "Affiliate" : "Admin"}
            </span>
          </div>
          <div className="pay-step-pill">
            <span className="pay-step-num">3</span>
            <span>Terima Link Khas &amp; Daftar</span>
          </div>
        </div>

        {initialAffiliate && (
          <div className="pay-ref-banner">
            <div>
              <strong>Rujukan Affiliate Disahkan:</strong>{" "}
              <span className="pay-ref-code">{initialAffiliate.name}</span>
            </div>
            <p className="pay-ref-note">
              Resit pembayaran anda akan dihantar terus ke WhatsApp Affiliate
              ini. Affiliate akan maklumkan Admin untuk pengesahan &amp; berikan
              Link Pendaftaran Khas kepada anda.
            </p>
          </div>
        )}

        {/* Step 1: 3 Packages + Optional Add-On */}
        <div className="pay-block">
          <h3 className="pay-block-title">1. Pilih Pakej Anda</h3>
          <div className="pkg-grid">
            {PACKAGES.map((pkg) => {
              const isSelected = pkg.id === selectedPkg.id;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  className={`pkg-card ${isSelected ? "pkg-card-selected" : ""}`}
                  onClick={() => setSelectedPkgId(pkg.id)}
                  aria-pressed={isSelected}
                >
                  <div className="pkg-card-top">
                    <span className="pkg-name">{pkg.name}</span>
                    {pkg.badge && (
                      <span className="pkg-badge">{pkg.badge}</span>
                    )}
                  </div>
                  <div className="pkg-price">{pkg.priceLabel}</div>
                  <p className="pkg-desc">{pkg.description}</p>
                  <ul className="pkg-features">
                    {pkg.features.map((feat) => (
                      <li key={feat}>✓ {feat}</li>
                    ))}
                  </ul>
                  <div
                    className={`pkg-select-indicator ${
                      isSelected ? "pkg-select-indicator-active" : ""
                    }`}
                  >
                    {isSelected ? "✓ Pakej Dipilih" : "Pilih Pakej Ini"}
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            className={`addon-card ${includeAddOn ? "addon-card-selected" : ""}`}
            onClick={() => setIncludeAddOn((prev) => !prev)}
            aria-pressed={includeAddOn}
          >
            <div className="addon-check" aria-hidden="true">
              {includeAddOn ? "✓" : ""}
            </div>
            <div className="addon-body">
              <div className="addon-top">
                <span className="addon-title">
                  {ADDON_FACE_TO_FACE.name}{" "}
                  <span className="addon-optional">(Opsyenal)</span>
                </span>
                <span className="addon-price">
                  +{ADDON_FACE_TO_FACE.priceLabel}
                </span>
              </div>
              <p className="addon-desc">{ADDON_FACE_TO_FACE.description}</p>
            </div>
          </button>
        </div>

        {/* Step 2: Payment Info + QR */}
        <div className="pay-block">
          <h3 className="pay-block-title">2. Buat Pembayaran</h3>
          <div className="pay-methods-grid">
            <div className="pay-bank-card">
              <div className="pay-bank-badge">ONLINE TRANSFER / BANK IN</div>
              <div className="pay-bank-rows">
                <div className="pay-bank-row">
                  <span className="pay-bank-label">Bank</span>
                  <strong className="pay-bank-value">
                    {PAYMENT_INFO.bankName}
                  </strong>
                </div>
                <div className="pay-bank-row">
                  <span className="pay-bank-label">Nama Akaun</span>
                  <strong className="pay-bank-value">
                    {PAYMENT_INFO.accountName}
                  </strong>
                </div>
                <div className="pay-bank-row">
                  <span className="pay-bank-label">No. Akaun</span>
                  <div className="pay-acc-copy-row">
                    <strong className="pay-acc-number">
                      {PAYMENT_INFO.accountNumberDisplay}
                    </strong>
                    <button
                      type="button"
                      className="pay-copy-btn"
                      onClick={handleCopyAccount}
                    >
                      {copiedAcc ? "✓ Disalin!" : "Salin"}
                    </button>
                  </div>
                </div>
                <div className="pay-bank-row pay-bank-row-total">
                  <span className="pay-bank-label">
                    Pakej &amp; Jumlah Bayaran
                  </span>
                  <strong className="pay-total-amount">
                    {formatPackageLabel(selectedPkg, includeAddOn)}
                  </strong>
                  {includeAddOn && (
                    <span className="pay-total-breakdown">
                      {selectedPkg.name} ({selectedPkg.priceLabel}) + Add-On
                      Kelas Face to Face ({ADDON_FACE_TO_FACE.priceLabel}) ={" "}
                      <strong>{formatRM(totalAmount)}</strong>
                    </span>
                  )}
                </div>
              </div>
              <p className="pay-bank-tip">
                Sila simpan tangkap layar (screenshot) atau PDF resit pembayaran
                anda untuk dihantar pada Langkah 3 di bawah.
              </p>
            </div>

            <div className="pay-qr-card">
              <div className="pay-bank-badge pay-qr-badge">DUITNOW QR</div>
              <div className="pay-qr-frame">
                <Image
                  src={PAYMENT_INFO.qrImagePath}
                  alt="DuitNow QR ILHAM HM LEGACY"
                  width={320}
                  height={480}
                  className="pay-qr-img"
                />
              </div>
              <a
                href={PAYMENT_INFO.qrImagePath}
                download="DuitNow-QR-ILHAM-HM-LEGACY.png"
                className="pay-download-qr-btn"
              >
                Muat Turun Gambar QR
              </a>
            </div>
          </div>
        </div>

        {/* Step 3: Send Receipt via WhatsApp */}
        <div className="pay-block">
          <h3 className="pay-block-title">
            3. Hantar Resit Pembayaran melalui WhatsApp
          </h3>
          <div className="pay-ws-card">
            <div className="pay-ws-target">
              <span className="pay-ws-target-label">
                Resit akan dihantar kepada:
              </span>
              <strong className="pay-ws-target-name">
                {receiptAction.isAffiliateTarget
                  ? `Affiliate: ${initialAffiliate?.name}`
                  : "Admin Lady Naco"}
              </strong>
              <p className="pay-ws-target-desc">
                {receiptAction.isAffiliateTarget
                  ? "Selepas anda hantar resit, Affiliate anda akan maklumkan Admin untuk semakan. Setelah bayaran disahkan, anda akan diberi Link Pendaftaran Khas (sekali guna) di bawah upline anda."
                  : "Selepas anda hantar resit, Admin akan semak bayaran & menghantar Link Pendaftaran Khas (sekali guna) kepada anda."}
              </p>
            </div>

            <div className="pay-ws-form-row">
              <div className="form-group">
                <label htmlFor="buyer-name-opt" className="form-label">
                  Nama Anda (Opsyenal — untuk mesej WhatsApp)
                </label>
                <input
                  id="buyer-name-opt"
                  type="text"
                  className="form-input"
                  placeholder="Contoh: Siti Nurhaliza"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                />
              </div>

              <a
                href={receiptAction.url}
                target="_blank"
                rel="noopener noreferrer"
                className="submit-whatsapp-btn pay-ws-btn"
              >
                <svg
                  className="whatsapp-icon"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.46 1.34 4.96L2 22l5.26-1.38a9.86 9.86 0 0 0 4.78 1.22h.01c5.46 0 9.91-4.45 9.91-9.91A9.85 9.85 0 0 0 12.04 2Zm5.76 14.07c-.24.68-1.42 1.3-1.96 1.38-.5.08-1.15.11-1.85-.11-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07 0-1.46.77-2.18 1.04-2.48.27-.3.59-.38.79-.38.2 0 .4 0 .57.01.18.01.43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.33.02.53-.1.2-.15.33-.3.51-.15.18-.32.4-.45.54-.15.15-.3.31-.13.61.18.3.78 1.29 1.68 2.09 1.15 1.03 2.13 1.35 2.43 1.5.3.15.48.13.66-.08.18-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.34.08.12.08.7-.16 1.38Z" />
                </svg>
                Hantar Resit ({formatRM(totalAmount)}) ke WS{" "}
                {receiptAction.isAffiliateTarget ? "Affiliate" : "Admin"}
              </a>
            </div>
          </div>
        </div>

        {/* Already have invite code */}
        <div className="pay-have-code-box">
          <div>
            <strong>
              Sudah terima Link / Kod Pendaftaran daripada Affiliate atau Admin?
            </strong>
            <p className="pay-have-code-sub">
              Masukkan kod sekali guna anda di halaman pendaftaran untuk aktifkan
              akaun &amp; dapatkan link affiliate anda.
            </p>
          </div>
          <Link href="/register" className="pay-register-link-btn">
            Daftar Guna Kod →
          </Link>
        </div>
      </div>
    </section>
  );
}
