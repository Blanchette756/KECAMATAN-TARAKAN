import { existsSync } from 'node:fs';
import { isIP } from 'node:net';
import path from 'node:path';
import { POLA_USERNAME } from '../constants/pola.js';
import { PANJANG_PASSWORD_MIN } from '../utils/password.js';

export type NodeEnv = 'development' | 'test' | 'production';
export type AuthMode = 'mock';
/** memory: data hilang saat restart. mysql: database MySQL/MariaDB. */
export type DbDriver = 'memory' | 'mysql';

export interface DbConfig {
  host: string;
  port: number;
  name: string;
  user: string;
  password: string;
}

export interface AppConfig {
  nodeEnv: NodeEnv;
  /** false bila NODE_ENV tidak diisi sama sekali (jatuh ke default "development"). */
  nodeEnvEksplisit: boolean;
  port: number;
  host: string;
  timezone: string;
  corsOrigins: string[];
  /**
   * false = jangan percaya X-Forwarded-For (koneksi langsung, tanpa proxy).
   * string = daftar IP/CIDR proxy tepercaya, dipisah koma (mis. "loopback" atau "127.0.0.1,10.0.0.0/8").
   * Nilai `true` (percaya semua hop) sengaja TIDAK didukung karena membuat IP bisa dipalsukan.
   */
  trustProxy: false | string;
  authMode: AuthMode;
  allowMockAuthInProduction: boolean;
  sessionTtlMinutes: number;
  maxSesiPerUser: number;
  auditLogMax: number;
  enableDocs: boolean;
  maxFileBytes: number;
  maxFilesPerPengajuan: number;
  rateLimit: { global: number; lacak: number; login: number; unggah: number };
  /** Kunci lacak per nomor registrasi setelah sejumlah percobaan gagal. */
  lacakLockout: { maxGagal: number; menit: number };
  seedDemoPengajuan: boolean;
  /** Salin akun dummy dari data/users.json ke database MySQL. Bawaan mati: database asli tanpa akun dummy. */
  salinAkunDummy: boolean;
  dbDriver: DbDriver;
  /** null bila dbDriver = memory. */
  db: DbConfig | null;
  /** Client ID Google untuk login warga. null = login Google belum diaktifkan. */
  googleClientId: string | null;
  /**
   * Captcha Cloudflare Turnstile di login warga. null = captcha mati (keduanya kosong).
   * siteKey tidak rahasia (dikirim ke frontend); secretKey rahasia dan hanya dipakai server.
   */
  turnstile: { siteKey: string; secretKey: string } | null;
  /** Akun Petugas Pelayanan pertama, dibuat saat start bila username itu belum ada. */
  petugasAwal: { username: string; password: string; nama: string } | null;
  dataDir: string;
  /**
   * File tempat berita disimpan agar tetap ada saat server dimulai ulang.
   * null saat tes (berita hanya di memori). Bawaan: data/runtime/berita.json; bisa dipindah lewat BERITA_FILE.
   */
  beritaFile: string | null;
  logLevel: string;
}

const NAMA_RENTANG_PROXY = new Set(['loopback', 'linklocal', 'uniquelocal']);

/** Validasi satu entri TRUST_PROXY: nama rentang, IP, atau IP/prefix. */
function entriProxyValid(entri: string): boolean {
  if (NAMA_RENTANG_PROXY.has(entri)) return true;
  const [ip, prefix, ...sisa] = entri.split('/');
  if (sisa.length > 0 || ip === undefined) return false;
  const versi = isIP(ip);
  if (versi === 0) return false;
  if (prefix === undefined) return true;
  if (!/^[0-9]{1,3}$/.test(prefix)) return false;
  const n = Number(prefix);
  return n >= 0 && n <= (versi === 4 ? 32 : 128);
}

function parseTrustProxy(raw: string | undefined): false | string {
  const v = (raw ?? '').trim();
  if (v === '' || v.toLowerCase() === 'false' || v === '0') return false;
  if (v.toLowerCase() === 'true' || v === '1' || /^[0-9]+$/.test(v)) {
    throw new ConfigError(
      'TRUST_PROXY tidak boleh "true" atau angka (membuat IP pengunjung bisa dipalsukan lewat X-Forwarded-For). ' +
        'Isi "false", atau daftar IP/CIDR proxy tepercaya, mis. TRUST_PROXY=loopback',
    );
  }
  const entri = v.split(',').map((s) => s.trim()).filter((s) => s.length > 0);
  for (const e of entri) {
    if (!entriProxyValid(e)) {
      throw new ConfigError(`TRUST_PROXY berisi entri tidak valid: "${e}" (gunakan IP, IP/prefix, atau loopback/linklocal/uniquelocal)`);
    }
  }
  return entri.join(',');
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(`[config] ${message}`);
    this.name = 'ConfigError';
  }
}

type Env = Record<string, string | undefined>;

function str(env: Env, key: string, fallback: string): string {
  const v = env[key];
  return v === undefined || v.trim() === '' ? fallback : v.trim();
}

function int(env: Env, key: string, fallback: number, min: number, max: number): number {
  const raw = env[key];
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new ConfigError(`${key} harus bilangan bulat antara ${min}–${max}, didapat "${raw}"`);
  }
  return n;
}

function bool(env: Env, key: string, fallback: boolean): boolean {
  const raw = env[key];
  if (raw === undefined || raw.trim() === '') return fallback;
  const v = raw.trim().toLowerCase();
  if (v === 'true' || v === '1') return true;
  if (v === 'false' || v === '0') return false;
  throw new ConfigError(`${key} harus "true" atau "false", didapat "${raw}"`);
}

function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * Membaca & memvalidasi konfigurasi. Fungsi murni (tidak membaca file),
 * sehingga mudah dites. Melempar ConfigError bila ada yang tidak valid.
 */
export function loadConfig(env: Env = process.env): AppConfig {
  const nodeEnvRaw = str(env, 'NODE_ENV', 'development');
  if (nodeEnvRaw !== 'development' && nodeEnvRaw !== 'test' && nodeEnvRaw !== 'production') {
    throw new ConfigError(`NODE_ENV tidak dikenal: "${nodeEnvRaw}"`);
  }
  const nodeEnv: NodeEnv = nodeEnvRaw;
  const isProd = nodeEnv === 'production';

  const authModeRaw = str(env, 'AUTH_MODE', 'mock');
  if (authModeRaw !== 'mock') {
    throw new ConfigError(`AUTH_MODE "${authModeRaw}" belum didukung (saat ini hanya "mock")`);
  }
  const authMode: AuthMode = authModeRaw;
  const allowMockAuthInProduction = bool(env, 'ALLOW_MOCK_AUTH_IN_PRODUCTION', false);

  // Pengaman utama: auth mock = siapa pun bisa login sebagai siapa pun.
  // Tidak boleh lolos ke production tanpa keputusan sadar.
  if (isProd && authMode === 'mock' && !allowMockAuthInProduction) {
    throw new ConfigError(
      'AUTH_MODE=mock tidak boleh dipakai di NODE_ENV=production. ' +
        'Jika ini memang server DEMO berisi data dummy, set ALLOW_MOCK_AUTH_IN_PRODUCTION=true.',
    );
  }

  const timezone = str(env, 'APP_TIMEZONE', 'Asia/Makassar');
  if (!isValidTimezone(timezone)) throw new ConfigError(`APP_TIMEZONE tidak valid: "${timezone}"`);

  const corsOrigins = str(env, 'CORS_ORIGINS', isProd ? '' : 'http://localhost:3001,http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  for (const origin of corsOrigins) {
    if (origin === '*') throw new ConfigError('CORS_ORIGINS tidak boleh "*" (sebutkan domain frontend secara eksplisit)');
    if (!/^https?:\/\/[^/\s]+$/.test(origin)) {
      throw new ConfigError(`CORS_ORIGINS berisi origin tidak valid: "${origin}" (format: https://domain.tld tanpa garis miring akhir)`);
    }
  }

  const dataDir = path.resolve(str(env, 'DATA_DIR', 'data'));

  const dbDriverRaw = str(env, 'DB_DRIVER', 'memory');
  if (dbDriverRaw !== 'memory' && dbDriverRaw !== 'mysql') {
    throw new ConfigError(`DB_DRIVER harus "memory" atau "mysql", didapat "${dbDriverRaw}"`);
  }
  const dbDriver: DbDriver = dbDriverRaw;
  let db: DbConfig | null = null;
  if (dbDriver === 'mysql') {
    const wajib = (key: string) => {
      const v = env[key];
      if (v === undefined || v.trim() === '') throw new ConfigError(`${key} wajib diisi bila DB_DRIVER=mysql`);
      return v.trim();
    };
    db = {
      host: str(env, 'DB_HOST', '127.0.0.1'),
      port: int(env, 'DB_PORT', 3306, 1, 65535),
      name: wajib('DB_NAME'),
      user: wajib('DB_USER'),
      // Tidak di-trim karena spasi bisa jadi bagian password.
      password: env.DB_PASSWORD ?? '',
    };
    if (db.password === '') throw new ConfigError('DB_PASSWORD wajib diisi bila DB_DRIVER=mysql');
  }

  const awalUsername = str(env, 'PETUGAS_AWAL_USERNAME', '').toLowerCase();
  const awalPassword = env.PETUGAS_AWAL_PASSWORD ?? '';
  const salinAkunDummy = bool(env, 'SALIN_AKUN_DUMMY', false);

  const googleClientId = str(env, 'GOOGLE_CLIENT_ID', '') || null;
  if (googleClientId !== null && !/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(googleClientId)) {
    throw new ConfigError('GOOGLE_CLIENT_ID tidak valid (bentuknya 1234567890-abc123.apps.googleusercontent.com)');
  }

  const turnstileSite = str(env, 'TURNSTILE_SITE_KEY', '');
  const turnstileSecret = str(env, 'TURNSTILE_SECRET_KEY', '');
  if ((turnstileSite === '') !== (turnstileSecret === '')) {
    throw new ConfigError('TURNSTILE_SITE_KEY dan TURNSTILE_SECRET_KEY harus diisi keduanya (captcha aktif) atau dikosongkan keduanya (captcha mati)');
  }
  for (const [nama, nilai] of [['TURNSTILE_SITE_KEY', turnstileSite], ['TURNSTILE_SECRET_KEY', turnstileSecret]] as const) {
    if (nilai !== '' && !/^[0-9A-Za-z_-]{10,200}$/.test(nilai)) throw new ConfigError(`${nama} tidak valid (salin persis dari dashboard Cloudflare Turnstile)`);
  }
  const turnstile = turnstileSite === '' ? null : { siteKey: turnstileSite, secretKey: turnstileSecret };

  let petugasAwal: AppConfig['petugasAwal'] = null;
  // Akun awal hanya dibuat bila keduanya terisi. Satu saja (mis. password sudah dihapus setelah akun dibuat)
  // tidak boleh menghentikan server.
  if (awalUsername !== '' && awalPassword !== '') {
    if (!new RegExp(POLA_USERNAME).test(awalUsername) || awalUsername.length < 3 || awalUsername.length > 50) {
      throw new ConfigError('PETUGAS_AWAL_USERNAME: 3-50 karakter, hanya huruf kecil, angka, titik, garis bawah, atau tanda hubung');
    }
    if (awalPassword.length < PANJANG_PASSWORD_MIN) throw new ConfigError(`PETUGAS_AWAL_PASSWORD minimal ${PANJANG_PASSWORD_MIN} karakter`);
    petugasAwal = { username: awalUsername, password: awalPassword, nama: str(env, 'PETUGAS_AWAL_NAMA', 'Petugas Pelayanan') };
  }

  return {
    nodeEnv,
    nodeEnvEksplisit: (env.NODE_ENV ?? '').trim() !== '',
    port: int(env, 'PORT', 3000, 1, 65535),
    host: str(env, 'HOST', '0.0.0.0'),
    timezone,
    corsOrigins,
    trustProxy: parseTrustProxy(env.TRUST_PROXY),
    authMode,
    allowMockAuthInProduction,
    sessionTtlMinutes: int(env, 'SESSION_TTL_MINUTES', 480, 5, 7 * 24 * 60),
    maxSesiPerUser: int(env, 'MAX_SESI_PER_USER', 5, 1, 50),
    auditLogMax: int(env, 'AUDIT_LOG_MAX', 10_000, 100, 1_000_000),
    enableDocs: bool(env, 'ENABLE_DOCS', !isProd),
    maxFileBytes: int(env, 'MAX_FILE_MB', 2, 1, 20) * 1024 * 1024,
    maxFilesPerPengajuan: int(env, 'MAX_FILES_PER_PENGAJUAN', 15, 1, 50),
    rateLimit: {
      global: int(env, 'RATE_LIMIT_GLOBAL', 120, 1, 100_000),
      lacak: int(env, 'RATE_LIMIT_LACAK', 10, 1, 10_000),
      login: int(env, 'RATE_LIMIT_LOGIN', 10, 1, 10_000),
      unggah: int(env, 'RATE_LIMIT_UNGGAH', 40, 1, 10_000),
    },
    lacakLockout: {
      maxGagal: int(env, 'LACAK_MAX_GAGAL', 5, 1, 1000),
      menit: int(env, 'LACAK_KUNCI_MENIT', 15, 1, 24 * 60),
    },
    // Data contoh otomatis hanya di development dengan data di memori. Ke MySQL hanya bila akun dummy
    // juga disalin, karena data contoh dibuat atas nama akun dummy.
    seedDemoPengajuan: bool(env, 'SEED_DEMO_PENGAJUAN', nodeEnv === 'development' && dbDriver === 'memory') && (dbDriver === 'memory' || salinAkunDummy),
    salinAkunDummy,
    dbDriver,
    db,
    googleClientId,
    turnstile,
    petugasAwal,
    dataDir,
    beritaFile: nodeEnv === 'test' ? null : path.resolve(str(env, 'BERITA_FILE', path.join(dataDir, 'runtime', 'berita.json'))),
    logLevel: str(env, 'LOG_LEVEL', nodeEnv === 'test' ? 'silent' : 'info'),
  };
}

/** Memuat file .env (jika ada) ke process.env. Variabel yang sudah ada tidak ditimpa. */
export function loadDotEnvFile(file = '.env'): void {
  if (existsSync(file)) process.loadEnvFile(file);
}
