# Aliran Sistem Website & Affiliate Lady Naco

> Dokumen rujukan visual & teks siap-pakai untuk penyediaan **Infografik Pembentangan Client**.

---

## 1. Konsep Utama Sistem

**Lady Naco** menggunakan model **Pendaftaran Terkawal (Bayar & Sahkan Dulu) + Auto-Affiliate (Member-Get-Member)**:
- Prospek **wajib pilih pakej, buat bayaran & hantar resit terlebih dahulu** sebelum dibenarkan mendaftar.
- Setiap ahli yang selesai mendaftar **automatik menjadi Affiliate baharu** dan terus menerima **Link Referral Sulit** miliknya sendiri untuk menjana **komisen RM50 (Level 1)** bagi setiap ahli baharu yang dibawa.
- Semua rekod disimpan secara automatik ke dalam **Google Sheets** (tanpa kos bulanan pangkalan data).

---

## 2. Carta Alir Penuh (Infographic Flow)

```mermaid
flowchart TD
    A["1. Affiliate A Kongsi Link Sulit\ndomain.com/r/token-sulit"] --> B["2. Prospek Klik Link\nSistem simpan rujukan secara tersembunyi (HttpOnly Cookie)\n& paparkan URL bersih: domain.com"]
    B --> C["3. Prospek Pilih Pakej & Buat Bayaran\nPakej Riak RM490 / Sombong RM6,590 / Bongkak RM16,090\n+ Opsyenal Add-On Face to Face RM150\nBayar ke MAYBANK ILHAM HM LEGACY / DuitNow QR"]
    C --> D{"Masuk melalui\nLink Affiliate?"}
    D -- "Ya (Link Affiliate A)" --> E["4A. Prospek Hantar Resit ke WhatsApp Affiliate A\n(Nombor WS Affiliate A dipilih automatik)"]
    D -- "Tidak (Direct)" --> F["4B. Prospek Hantar Resit Terus ke WhatsApp Admin"]
    E --> G["5. Affiliate A Maklumkan Admin / Akaun\nuntuk semakan bayaran masuk bank"]
    F --> H["6. Admin / Akaun Sahkan Duit Masuk\n& Jana Link Pendaftaran Sekali Guna\ndomain.com/j/LN-XXXXXX"]
    G --> H
    H --> I["7. Link Sekali Guna Dihantar Kepada Prospek\n(melalui Affiliate A atau terus dari Admin)"]
    I --> J["8. Prospek Lengkapkan Pendaftaran di /register\n(Nama, Email, No Telefon WS, Kata Laluan)"]
    J --> K["9. Automatik Selesai dalam 1 Klik!"]
    K --> L["Kod Pendaftaran Terus Mati (Used)\nTidak boleh diguna semula atau dikongsi"]
    K --> M["Prospek Jadi Ahli Verified\n& Automatik Dapat ID + Link Affiliate Sendiri"]
    K --> N["Komisen RM50 (Level 1) Direkodkan\nuntuk Affiliate A di Dashboard & Portal"]
    M --> O["10. Ahli Baharu Pula Kongsi Link Sendiri\n& Pusingan Berulang!"]
```

---

## 3. Aliran Interaksi Antara Pihak (Sequence Flow)

```mermaid
sequenceDiagram
    actor Prospek as Prospek (Client Baharu)
    participant Web as Website Lady Naco
    actor AffA as Affiliate A (Upline)
    actor Admin as Admin / Akaun
    participant Sheet as Google Sheets

    AffA->>Prospek: Kongsi link sulit (/r/token)
    Prospek->>Web: Buka link → Redirect ke / (URL bersih, cookie dikunci)
    Prospek->>Web: Pilih pakej (+ Add-On jika mahu) & bayar ke Maybank / QR
    Prospek->>AffA: Klik butang WS → Hantar resit bayaran ke WhatsApp Affiliate A
    AffA->>Admin: Forward resit & maklumkan untuk semakan bank
    Admin->>Web: Sahkan duit masuk → Jana Link Sekali Guna (/j/LN-XXXXXX)
    Web->>Sheet: Simpan kod status "Unused" (Tab Invites)
    Admin->>AffA: Hantar Link Sekali Guna melalui WhatsApp
    AffA->>Prospek: Berikan Link Sekali Guna kepada Prospek
    Prospek->>Web: Buka link → Isi borang pendaftaran & cipta kata laluan
    Web->>Sheet: 1) Tandakan kod "Used" · 2) Rekod ahli Verified · 3) Cipta Affiliate Baharu (LN002)
    Web-->>Prospek: Paparkan ID & Link Affiliate Sendiri + Auto-Login Portal Affiliate
    Admin->>Sheet: Bayar & tandakan Komisen RM50 "Credited" untuk Affiliate A
```

---

## 4. Teks Ringkas 6 Kotak (Siap-Pakai Untuk Infografik Canva / Slide)

### Kotak 1 — Kongsi Link Sulit
> **Affiliate A** kongsi link rujukan uniknya. Sebaik prospek klik, rujukan dikunci secara rahsia di belakang tabir dan URL kekal bersih tanpa sebarang ID.

### Kotak 2 — Pilih Pakej & Bayar
> Prospek pilih salah satu daripada **3 pakej rasmi** (serta opsyenal Add-On Kelas Face to Face) dan buat bayaran terus ke akaun **Maybank ILHAM HM LEGACY** atau imbas **DuitNow QR**.

### Kotak 3 — Hantar Resit ke WhatsApp
> Prospek klik butang WhatsApp — mesej tempahan & resit **automatik dihantar ke WhatsApp Affiliate A** (atau terus ke Admin jika masuk tanpa link affiliate).

### Kotak 4 — Semakan Duit & Jana Link Khas
> Affiliate A maklumkan bahagian **Akaun / Admin**. Selepas bayaran disahkan masuk bank, Admin jana **Link Pendaftaran Sekali Guna** khas di bawah upline tersebut.

### Kotak 5 — Daftar & Automatik Jadi Affiliate
> Prospek daftar menggunakan link khas itu. Kod pendaftaran **terus mati (sekali guna)**, status terus **Verified**, dan ahli baharu **automatik dapat ID + Link Affiliate sendiri**.

### Kotak 6 — Rekod & Kredit Komisen RM50
> Sistem automatik rekod **komisen RM50 (Level 1)** untuk Affiliate A. Affiliate boleh pantau senarai client & baki komisen di **Portal Affiliate**, manakala Akaun tandakan *Sudah Kredit* selepas pembayaran dibuat.

---

## 5. Senarai Pakej & Maklumat Pembayaran

| Pakej | Harga | Catatan |
|---|---|---|
| **Pakej Riak** | **RM490** | Pakej permulaan |
| **Pakej Sombong** | **RM6,590** | Pakej pertengahan |
| **Pakej Bongkak** | **RM16,090** | Pakej eksklusif |
| **Add-On Kelas Face to Face** *(Opsyenal)* | **+RM150** | Boleh ditambah pada mana-mana pakej |

- **Bank:** MAYBANK
- **Nama Akaun:** ILHAM HM LEGACY
- **No. Akaun:** `5626 7429 3101` *(+ DuitNow QR sedia dimuat turun)*
- **Struktur Komisen:** **RM50 / ahli disahkan (Level 1 sahaja)**

---

## 6. Peranan Pengguna & Kawalan Akses

| Peranan | Halaman Login | Akaun | Hak Akses Utama |
|---|---|---|---|
| **Admin Utama** | `/admin` | `nacozy696@gmail.com` | Akses penuh: Daftar affiliate permulaan, aktif/nyahaktif affiliate, reset kata laluan, jana link pendaftaran sekali guna, semak client, kredit komisen RM50, eksport CSV |
| **Akaun / Semak Duit** | `/admin` | `account@ladynaco.com` | Fokus kewangan: Sahkan bayaran masuk, **jana link pendaftaran sekali guna**, verify/reject client, **tandakan komisen RM50 sudah kredit**, eksport CSV |
| **Affiliate / Ahli** | `/affiliate` | Email / ID (`LN001`) / No Telefon | Salin & kongsi link referral sulit sendiri, butang pantas hantar resit client ke WS Admin, lihat **client Level 1 bawah sendiri sahaja** & status komisen RM50 |

---

## 7. Kelebihan & Ciri Keselamatan Utama (Untuk Pembentangan Client)

1. **100% Terkawal — Tiada Daftar Sebelum Bayar**
   - Tiada borang daftar terbuka di landing page. Pendaftaran di `/register` disekat oleh pelayan tanpa **Link / Kod Sekali Guna** yang dijana oleh Admin/Akaun selepas duit disahkan masuk.
2. **Link Sekali Guna (Anti-Kongsi)**
   - Setiap link pendaftaran (`/j/LN-XXXXXX`) hanya boleh digunakan **1 kali sahaja**. Sebaik prospek selesai daftar, kod terus mati (`Used`) dan tidak boleh dikongsi kepada orang lain.
3. **Link Affiliate Sulit & URL Bersih (Anti-Edit)**
   - ID affiliate (`LN001`, `LN002`) **tidak dipaparkan dalam URL**. Link menggunakan token disulitkan (`/r/<token>`) dan disimpan dalam **HttpOnly Cookie** lalu redirect ke `/` — mustahil untuk orang luar teka atau ubah ID upline.
4. **Privasi Data Affiliate Terjamin**
   - Setiap affiliate yang log masuk ke `/affiliate` **hanya boleh melihat client Level 1 bawah dirinya sendiri sahaja** (tidak dapat melihat data atau komisen affiliate lain).
5. **Pengasingan Tugas Admin & Bahagian Akaun**
   - Bahagian Akaun (`account@ladynaco.com`) boleh fokus menyemak resit, menjana link pendaftaran & mengkreditkan komisen RM50 tanpa mengganggu tetapan akaun affiliate yang dikawal oleh Admin Utama (`nacozy696@gmail.com`).
6. **Pangkalan Data Automatik di Google Sheets**
   - Semua rekod tersusun rapi dalam 3 tab automatik:
     - **`Sheet1`** — Rekod lengkap ahli (Tarikh, Nama, Email, Telefon, Status, Upline, Komisen, Pakej, Kod Daftar, ID Affiliate Sendiri)
     - **`Affiliates`** — Senarai semua affiliate aktif, upline & kata laluan tersulit
     - **`Invites`** — Rekod audit setiap link sekali guna (siapa jana, untuk upline mana, status `Unused`/`Used`/`Revoked`, dan siapa yang menggunakannya)

---

## 8. Cara Bermula (Hari Pertama)

1. **Admin Utama** log masuk ke `/admin` (`nacozy696@gmail.com`) dan daftarkan **Affiliate Pertama** (`LN001`) di tab *Urus Affiliate & Komisen*.
2. **Affiliate Pertama** terima link sulitnya (`/r/<token>`) dan mula berkongsi kepada prospek.
3. Setiap prospek yang bayar, disahkan oleh **Akaun / Admin**, dan daftar guna link sekali guna akan **automatik menjadi `LN002`, `LN003`, dan seterusnya** — sistem berkembang secara automatik!
