export interface PackageOption {
  id: string;
  name: string;
  price: number;
  priceLabel: string;
  badge?: string;
  description: string;
  features: string[];
}

export const ADMIN_WHATSAPP_NUMBER = "60104282163";
export const COMMISSION_PER_VERIFIED_CLIENT = 50;

export const PAYMENT_INFO = {
  bankName: "MAYBANK",
  accountName: "ILHAM HM LEGACY",
  accountNumberDisplay: "5626 7429 3101",
  accountNumberRaw: "562674293101",
  qrImagePath: "/qr-payment.png",
} as const;

export const ADDON_FACE_TO_FACE = {
  id: "ADDON_F2F",
  name: "Add-On Kelas Face to Face",
  price: 150,
  priceLabel: "RM150",
  description:
    "Sesi personal atau group coaching sehari bersama team, penerangan ilmu A–Z secara bersemuka (makan & minum disediakan).",
} as const;

/**
 * Ubah nama, harga, penerangan & senarai kelebihan pakej di sini bila-bila masa.
 */
export const PACKAGES: PackageOption[] = [
  {
    id: "RIAK",
    name: "Pakej Riak",
    price: 490,
    priceLabel: "RM490",
    description: "Pakej permulaan Lady Naco untuk mula langkah pertama anda.",
    features: [
      "Akses ilmu & sistem Lady Naco",
      "Akses LadyNaco Circle WhatsApp",
      "Sesi Zoom Meeting setiap minggu",
      "Akaun & link Affiliate sendiri (komisen RM50/client)",
    ],
  },
  {
    id: "SOMBONG",
    name: "Pakej Sombong",
    price: 6590,
    priceLabel: "RM6,590",
    badge: "Pilihan Popular",
    description: "Pakej pertengahan dengan bimbingan & kapasiti lebih mantap.",
    features: [
      "Semua kelebihan dalam Pakej Riak",
      "Bimbingan lanjutan bersama team Lady Naco",
      "Strategi pemaksimumkan aset digital",
      "Akaun & link Affiliate sendiri (komisen RM50/client)",
    ],
  },
  {
    id: "BONGKAK",
    name: "Pakej Bongkak",
    price: 16090,
    priceLabel: "RM16,090",
    badge: "Eksklusif",
    description: "Pakej tertinggi & eksklusif dengan sokongan penuh bersama mentor.",
    features: [
      "Semua kelebihan dalam Pakej Sombong",
      "Sokongan keutamaan & bimbingan eksklusif",
      "Pecutan penuh sistem bersama team",
      "Akaun & link Affiliate sendiri (komisen RM50/client)",
    ],
  },
];

export function formatRM(amount: number): string {
  return `RM${amount.toLocaleString("en-MY")}`;
}

export function formatPackageLabel(
  pkg: PackageOption,
  includeAddOn = false
): string {
  if (!includeAddOn) {
    return `${pkg.name} (${pkg.priceLabel})`;
  }
  const total = pkg.price + ADDON_FACE_TO_FACE.price;
  return `${pkg.name} + ${ADDON_FACE_TO_FACE.name} (${formatRM(total)})`;
}

export function formatWhatsAppTarget(phone: string): string | null {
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
