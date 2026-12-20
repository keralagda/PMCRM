/** Payload format stored in each machine QR code. Plain text so any scanner can read it. */
const PREFIX = "powerline:machine:";

export function qrPayload(serial: string): string {
  return `${PREFIX}${serial.trim()}`;
}

/** Accepts the full QR payload or a plain serial typed by hand. */
export function parseQrCode(raw: string): string {
  const text = raw.trim();
  if (text.toLowerCase().startsWith(PREFIX)) return text.slice(PREFIX.length).trim();
  return text;
}
