import { useEffect, useRef, useState } from 'react';
import { ApiError, googleConfig, masukGoogle, masukTiruan } from '../api';
import { Icon } from '../components/Icon';
import { Galat } from '../components/portal';
import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import { WHATSAPP } from '../data/kontak';
import { muatGoogle } from '../google';
import { muatTurnstile } from '../turnstile';
import { ambilSesi, simpanSesi, tujuanAman, type Pengguna } from '../sesi';

const KEUNGGULAN = ['Masuk dengan akun Google, tanpa membuat kata sandi baru', 'Ajukan 9 layanan administrasi dan unggah berkas dari HP', 'Pantau status: diperiksa, divalidasi, ditandatangani, selesai'];

/** Sesudah masuk: warga yang profilnya belum lengkap diarahkan ke Lengkapi Profil dulu. */
function lanjut(hasil: { token: string; user: Pengguna }) {
  simpanSesi(hasil);
  const tujuan = tujuanAman('/permohonan');
  window.location.assign(hasil.user.profil_lengkap ? tujuan : `/profil?ke=${encodeURIComponent(tujuan)}`);
}

export function Masuk() {
  const tombol = useRef<HTMLDivElement>(null);
  const kotakCaptcha = useRef<HTMLDivElement>(null);
  const [siap, setSiap] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  /** Captcha diaktifkan di backend (ada site key Turnstile). */
  const [pakaiCaptcha, setPakaiCaptcha] = useState(false);
  /** Token captcha terbaru. Disimpan juga di ref karena callback Google dibuat sekali saat halaman dimuat. */
  const [captcha, setCaptcha] = useState<string | null>(null);
  const captchaRef = useRef<string | null>(null);
  const ulangCaptcha = useRef<() => void>(() => undefined);

  const aturCaptcha = (token: string | null) => {
    captchaRef.current = token;
    setCaptcha(token);
  };

  useEffect(() => {
    if (ambilSesi()) {
      window.location.replace(tujuanAman('/permohonan'));
      return;
    }
    let batal = false;
    let hapusCaptcha = () => undefined as void;
    (async () => {
      try {
        const { client_id, turnstile_site_key } = await googleConfig();
        if (!client_id) throw new ApiError('Login Google belum diaktifkan. Hubungi petugas kecamatan.');
        if (turnstile_site_key) {
          setPakaiCaptcha(true);
          const turnstile = await muatTurnstile();
          if (batal || !kotakCaptcha.current) return;
          const widget = turnstile.render(kotakCaptcha.current, {
            sitekey: turnstile_site_key,
            language: 'id',
            theme: 'light',
            callback: (token) => aturCaptcha(token),
            'expired-callback': () => aturCaptcha(null),
            'error-callback': () => aturCaptcha(null),
          });
          // Token hanya bisa dipakai sekali: setelah percobaan masuk gagal, kotaknya diulang untuk token baru.
          ulangCaptcha.current = () => {
            aturCaptcha(null);
            turnstile.reset(widget);
          };
          hapusCaptcha = () => turnstile.remove(widget);
        }
        const google = await muatGoogle();
        if (batal || !tombol.current) return;
        google.initialize({
          client_id,
          ux_mode: 'popup',
          callback: async ({ credential }) => {
            setGalat(null);
            if (turnstile_site_key && !captchaRef.current) {
              setGalat('Centang kotak pemeriksaan keamanan dulu, lalu pilih akun Google lagi.');
              return;
            }
            try {
              lanjut(await masukGoogle(credential, captchaRef.current));
            } catch (error) {
              setGalat(error instanceof ApiError ? error.message : 'Gagal masuk.');
              ulangCaptcha.current();
            }
          },
        });
        google.renderButton(tombol.current, { theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', width: 320, locale: 'id' });
        setSiap(true);
      } catch (error) {
        if (!batal) setGalat(error instanceof Error ? error.message : 'Tombol Google gagal dimuat.');
      }
    })();
    return () => {
      batal = true;
      hapusCaptcha();
    };
  }, []);

  /** Tombol Google baru bisa ditekan setelah lolos pemeriksaan keamanan. */
  const tungguCaptcha = pakaiCaptcha && !captcha;

  const masukDummy = async () => {
    try {
      lanjut(await masukTiruan('warga1@example.com'));
    } catch (error) {
      setGalat(error instanceof ApiError ? error.message : 'Gagal masuk.');
    }
  };

  return (
    <>
      <SiteHeader aktif="" />
      <main className="masuk">
        <div className="masuk__kartu">
          <aside className="masuk__sisi only-desktop">
            <div className="masuk__atas">
              <p className="overline overline--accent">Portal layanan online</p>
              <h2 className="info-judul__teks">Satu akun Google untuk semua layanan kecamatan</h2>
              <ul className="masuk__daftar">
                {KEUNGGULAN.map((isi) => (
                  <li key={isi}>
                    <span className="centang">
                      <Icon name="check" ukuran={12} />
                    </span>
                    {isi}
                  </li>
                ))}
              </ul>
            </div>
            <p className="masuk__kaki">Gratis · Selesai maks. 1 hari kerja setelah berkas lengkap</p>
          </aside>

          <div className="masuk__form">
            <h1 className="masuk__judul">Masuk ke Portal Layanan</h1>
            <p className="teks-sekunder">Gunakan akun Google (Gmail) Anda. Tidak perlu membuat kata sandi dan tidak perlu mengunggah KTP untuk masuk.</p>
            {pakaiCaptcha && <p className="baris__meta">1. Centang pemeriksaan keamanan di bawah ini.</p>}
            {/* Selalu ada di halaman supaya skrip captcha tidak menunggu React menggambarnya. Kosong bila captcha mati. */}
            <div ref={kotakCaptcha} className={pakaiCaptcha ? 'masuk__captcha' : undefined} />
            {pakaiCaptcha && siap && <p className="baris__meta">2. Lalu tekan tombol Google.</p>}
            <div
              ref={tombol}
              aria-busy={!siap}
              aria-disabled={tungguCaptcha || undefined}
              title={tungguCaptcha ? 'Centang pemeriksaan keamanan dulu' : undefined}
              style={tungguCaptcha ? { opacity: 0.45, pointerEvents: 'none', filter: 'grayscale(1)' } : undefined}
            />
            {!siap && !galat && <p className="baris__meta">Memuat tombol Google…</p>}
            <Galat pesan={galat} />
            <div className="cara-masuk">
              <p className="baris__judul">Cara masuk</p>
              <p className="tile__desc">1. Pilih akun Google Anda</p>
              <p className="tile__desc">2. Saat pertama kali masuk, lengkapi NIK, nomor HP, dan alamat</p>
              <p className="tile__desc">3. Ajukan permohonan dan pantau statusnya</p>
            </div>
            <p className="baris__meta">
              Belum punya akun Google?{' '}
              <a className="tautan-polos" href="https://accounts.google.com/signup" target="_blank" rel="noreferrer">
                Buat akun Gmail
              </a>{' '}
              secara gratis, lalu kembali ke halaman ini.
            </p>
            <p className="baris__meta">
              Dengan masuk, Anda menyetujui <a className="tautan-polos" href="/kebijakan-privasi">Kebijakan Privasi</a>. Butuh bantuan? WhatsApp {WHATSAPP}
            </p>
            <p className="baris__meta">
              Petugas kecamatan? <a className="tautan-polos" href="/masuk-petugas">Masuk sebagai petugas</a>
            </p>
            {import.meta.env.DEV && (
              <button type="button" className="tautan-polos" onClick={masukDummy}>
                Mode pengembangan: masuk dengan akun dummy warga
              </button>
            )}
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
