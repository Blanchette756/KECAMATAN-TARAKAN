/**
 * Hasil pemeriksaan captcha Cloudflare Turnstile.
 * - `lolos`: Cloudflare menyatakan token sah.
 * - `ditolak`: token salah, kedaluwarsa, atau sudah pernah dipakai.
 * - `tak-terjangkau`: Cloudflare tidak bisa dihubungi atau jawabannya rusak.
 */
export type HasilCaptcha = 'lolos' | 'ditolak' | 'tak-terjangkau';

/** Memeriksa token dari kotak Turnstile di halaman Masuk. Bisa diganti di tes. */
export type VerifikasiCaptcha = (token: string) => Promise<HasilCaptcha>;

const ALAMAT_PERIKSA = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const BATAS_WAKTU_MS = 8_000;

/**
 * IP pengunjung sengaja tidak dikirim: di Hostinger `req.ip` adalah alamat perantara (CDN/LiteSpeed) yang dipakai
 * bersama, bukan IP warga, dan IP yang salah justru bisa membuat token yang sah dinilai mencurigakan.
 */
export function buatVerifikasiTurnstile(secret: string): VerifikasiCaptcha {
  return async (token) => {
    try {
      const res = await fetch(ALAMAT_PERIKSA, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ secret, response: token }),
        signal: AbortSignal.timeout(BATAS_WAKTU_MS),
      });
      if (!res.ok) return 'tak-terjangkau';
      const hasil = (await res.json()) as { success?: unknown };
      return hasil.success === true ? 'lolos' : 'ditolak';
    } catch {
      return 'tak-terjangkau';
    }
  };
}
