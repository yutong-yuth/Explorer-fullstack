import QRCode from "qrcode";

import { getAppUrl } from "@/lib/payments";

/** Staff number printed on the ID card, e.g. EXP-0007. */
export function staffNumber(employeeNo: number) {
  return `EXP-${String(employeeNo).padStart(4, "0")}`;
}

/** Public verification page the card's QR code opens. */
export function staffCardUrl(cardToken: string) {
  return `${getAppUrl()}/staff/${cardToken}`;
}

export async function staffCardQr(cardToken: string) {
  return QRCode.toDataURL(staffCardUrl(cardToken), { errorCorrectionLevel: "M", margin: 1, width: 480 });
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}
