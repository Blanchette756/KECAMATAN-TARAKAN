/**
 * Data Dashboard CCTV (/cctv).
 *
 * Daftar kamera di sini statis; status (heartbeat) dan log koneksi diambil dari backend:
 *   GET /api/v1/cctv/status → { data: { kamera: StatusKamera[], log: LogStatus[] } }
 * `log` berasal dari tabel MySQL `cctv_status_logs` (terbaru di urutan pertama).
 * Selama endpoint itu belum ada, halaman memakai data contoh supaya tampilannya tetap bisa diperiksa.
 *
 * Alamat stream HLS diambil dari VITE_CCTV_URL, misalnya https://stream.kectarakantimur.com/hls,
 * menjadi {VITE_CCTV_URL}/{slug}/index.m3u8 (utama) dan {VITE_CCTV_URL}/{slug}_sub/index.m3u8 (sub-stream HP).
 */

export type Zona = 'pesisir' | 'banjir';
export type StatusServer = 'ONLINE' | 'DEGRADED' | 'OFFLINE';

export interface Kamera {
  kode: string;
  slug: string;
  nama: string;
  zona: Zona;
  alamat: string;
  /** Kata kunci pencarian Google Maps. Ganti dengan koordinat pemasangan jika sudah dipasang. */
  peta: string;
  /** Acuan visual untuk membaca tayangan. */
  acuan: string;
  resolusi: string;
  resolusiSub: string;
  fps: number;
}

export const ZONA: Record<Zona, string> = { pesisir: 'Jalan Pesisir', banjir: 'Rawan Banjir' };
export const LABEL_ZONA: Record<Zona, string> = { pesisir: 'Pesisir', banjir: 'Banjir' };

export const KAMERA: Kamera[] = [
  {
    kode: 'CAM-AMAL-01',
    slug: 'amal',
    nama: 'Pantai Amal',
    zona: 'pesisir',
    alamat: 'Jalan pesisir Pantai Amal, Kel. Pantai Amal',
    peta: 'Pantai Amal, Tarakan Timur, Kota Tarakan',
    acuan: 'Air pasang yang melewati tanggul dan menyentuh bahu jalan menandakan jalur pesisir perlu diwaspadai.',
    resolusi: '720p',
    resolusiSub: '360p',
    fps: 15,
  },
  {
    kode: 'CAM-BATU-01',
    slug: 'batu',
    nama: 'Tanjung Batu',
    zona: 'pesisir',
    alamat: 'Ruas jalan Tanjung Batu, Kel. Pantai Amal',
    peta: 'Tanjung Batu, Pantai Amal, Kota Tarakan',
    acuan: 'Perhatikan genangan di tikungan dan arus kendaraan; antrean panjang biasanya tanda ada hambatan di depan.',
    resolusi: '720p',
    resolusiSub: '360p',
    fps: 15,
  },
  {
    kode: 'CAM-PASIR-01',
    slug: 'pasir',
    nama: 'Tanjung Pasir',
    zona: 'pesisir',
    alamat: 'Ruas jalan Tanjung Pasir, Kel. Pantai Amal',
    peta: 'Tanjung Pasir, Pantai Amal, Kota Tarakan',
    acuan: 'Pasir atau air laut yang menutupi marka jalan menandakan jalur sebaiknya dilalui dengan hati-hati.',
    resolusi: '720p',
    resolusiSub: '360p',
    fps: 15,
  },
  {
    kode: 'CAM-BNJR-01',
    slug: 'banjir',
    nama: 'Titik Rawan Banjir',
    zona: 'banjir',
    alamat: 'Saluran drainase utama, Kel. Kampung Empat',
    peta: 'Kampung Empat, Tarakan Timur, Kota Tarakan',
    acuan: 'Batas bahu jalan terendam menandakan genangan lebih dari 20 cm. Air yang mencapai bibir drainase tanda saluran penuh.',
    resolusi: '720p',
    resolusiSub: '360p',
    fps: 15,
  },
];

/** Interval pembaruan status (detik). */
export const INTERVAL_PEMBARUAN = 30;
/** Jeda sebelum pemutar mencoba menyambung ulang kamera yang terputus (detik). */
export const JEDA_SAMBUNG_ULANG = 5;

const STREAM = (import.meta.env.VITE_CCTV_URL as string | undefined)?.replace(/\/$/, '') ?? '';

/** Alamat playlist HLS, atau null jika server stream belum diatur. */
export const alamatStream = (kamera: Kamera, sub: boolean) => (STREAM ? `${STREAM}/${kamera.slug}${sub ? '_sub' : ''}/index.m3u8` : null);

export const tautanPetaKamera = (kamera: Kamera) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(kamera.peta)}`;

export interface StatusKamera {
  kode: string;
  status: StatusServer;
  /** Waktu heartbeat terakhir yang berhasil (ISO). */
  terakhir_aktif: string | null;
  latensi_ms: number | null;
  /** Waktu server memeriksa kamera (ISO). */
  dicek: string;
}

export interface LogStatus {
  id: number;
  waktu: string;
  kode: string;
  status: StatusServer;
  latensi_ms: number | null;
}

export interface DataStatus {
  kamera: StatusKamera[];
  log: LogStatus[];
  /** true jika backend belum menyediakan data sehingga yang tampil adalah data contoh. */
  contoh: boolean;
}

const API_URL = `${import.meta.env.VITE_API_URL ?? ''}/api/v1`;

export async function ambilStatusCctv(): Promise<DataStatus> {
  const pengendali = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const batas = pengendali ? setTimeout(() => pengendali.abort(), 5000) : null;
  try {
    const res = await fetch(`${API_URL}/cctv/status`, pengendali ? { signal: pengendali.signal } : undefined);
    if (!res.ok) throw new Error(String(res.status));
    const body = (await res.json()) as { data?: { kamera?: unknown; log?: unknown } } | null;
    if (!Array.isArray(body?.data?.kamera)) throw new Error('Format tidak dikenal');
    const kamera = body.data.kamera.filter((item): item is StatusKamera => Boolean(item && typeof item === 'object' && typeof (item as { kode?: unknown }).kode === 'string'));
    const log = Array.isArray(body.data.log)
      ? body.data.log.filter((item): item is LogStatus => Boolean(item && typeof item === 'object' && typeof (item as { kode?: unknown }).kode === 'string'))
      : [];
    return { kamera, log, contoh: false };
  } catch {
    return statusContoh();
  } finally {
    if (batas !== null) clearTimeout(batas);
  }
}

/* ---------- Data contoh (dipakai sampai endpoint backend tersedia) ---------- */

const KAMERA_MATI = 'CAM-BNJR-01';
const MATI_SEJAK = Date.now() - 16 * 60 * 1000;
let logContoh: LogStatus[] = [];
let idLog = 1;

const acak = (min: number, max: number) => Math.round(min + Math.random() * (max - min));

function cekContoh(waktu: number): StatusKamera[] {
  return KAMERA.map(({ kode }) => {
    if (kode === KAMERA_MATI) return { kode, status: 'OFFLINE', terakhir_aktif: new Date(MATI_SEJAK).toISOString(), latensi_ms: null, dicek: new Date(waktu).toISOString() };
    // Sesekali satu kamera pesisir melambat, seperti Wi-Fi pesisir yang tidak stabil.
    const lambat = kode === 'CAM-PASIR-01' && Math.random() < 0.25;
    return {
      kode,
      status: lambat ? 'DEGRADED' : 'ONLINE',
      terakhir_aktif: new Date(waktu).toISOString(),
      latensi_ms: lambat ? acak(900, 1600) : acak(140, 420),
      dicek: new Date(waktu).toISOString(),
    };
  });
}

function catat(hasil: StatusKamera[]) {
  const baru = hasil.map((k) => ({ id: idLog++, waktu: k.dicek, kode: k.kode, status: k.status, latensi_ms: k.latensi_ms }));
  logContoh = [...baru.reverse(), ...logContoh].slice(0, 40);
}

function statusContoh(): DataStatus {
  const sekarang = Date.now();
  if (logContoh.length === 0) {
    // Riwayat awal: beberapa putaran pengecekan sebelumnya.
    for (let putaran = 4; putaran >= 1; putaran--) catat(cekContoh(sekarang - putaran * INTERVAL_PEMBARUAN * 1000));
  }
  const kamera = cekContoh(sekarang);
  catat(kamera);
  return { kamera, log: logContoh, contoh: true };
}

/* ---------- Format waktu WITA ---------- */

const ZONA_WAKTU = 'Asia/Makassar';

export type MasukanTanggal = Date | string | number | null | undefined;

export function uraiTanggal(nilai: MasukanTanggal): Date | null {
  if (nilai instanceof Date) return Number.isNaN(nilai.getTime()) ? null : nilai;
  if (typeof nilai === 'string') {
    if (nilai.trim() === '') return null;
    const d = new Date(nilai);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof nilai === 'number' && Number.isFinite(nilai)) {
    const d = new Date(nilai);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/** 16.45.10 */
export function jamWita(nilai: MasukanTanggal): string {
  const d = uraiTanggal(nilai);
  return d ? d.toLocaleTimeString('id-ID', { timeZone: ZONA_WAKTU, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }) : '–';
}

/** 16.45 */
export function jamMenitWita(nilai: MasukanTanggal): string {
  const d = uraiTanggal(nilai);
  return d ? d.toLocaleTimeString('id-ID', { timeZone: ZONA_WAKTU, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '–';
}

/** Selasa, 8 Desember 2026 */
export function tanggalWita(nilai: MasukanTanggal): string {
  const d = uraiTanggal(nilai);
  return d ? d.toLocaleDateString('id-ID', { timeZone: ZONA_WAKTU, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '–';
}

const FORMAT_OSD = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_WAKTU,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

/** Cap waktu ala OSD kamera: 2026-12-08 16:45:10 */
export function osdWita(nilai: MasukanTanggal): string {
  const d = uraiTanggal(nilai);
  if (!d) return '–';
  const p = Object.fromEntries(FORMAT_OSD.formatToParts(d).map((b) => [b.type, b.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}
