"use client";

import Link from "next/link";

export default function RegistrationNav() {
  const scrollToPackages = () => {
    const el = document.getElementById("pakej");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <a href="#" className="navbar-brand">
          <span className="navbar-badge">LADY NACO</span>
        </a>

        <div className="navbar-actions">
          <Link href="/affiliate" className="navbar-login">
            Login Affiliate
          </Link>
          <Link href="/admin" className="navbar-login navbar-login-subtle">
            Admin
          </Link>
          <button
            type="button"
            className="navbar-cta"
            onClick={scrollToPackages}
          >
            Pilih Pakej &amp; Bayar
          </button>
        </div>
      </div>
    </header>
  );
}
