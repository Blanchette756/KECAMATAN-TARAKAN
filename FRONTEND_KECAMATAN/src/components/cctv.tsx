import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import {
  alamatStream,
  JEDA_SAMBUNG_ULANG,
  jamMenitWita,
  jamWita,
  LABEL_ZONA,
  osdWita,
  tautanPetaKamera,
  type Kamera,
  type LogStatus,
  type StatusKamera,
  type StatusServer,
} from '../data/cctv';

/* ---------- Ikon garis (warna mengikuti currentColor, jadi bisa putih di atas video) ---------- */

const PATH = {
  kamera: (
    <>
      <path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" />
      <rect x="2" y="6" width="14" height="12" rx="2" />
    </>
  ),
  'kamera-mati': (
    <>
      <path d="M10.66 6H14a2 2 0 0 1 2 2v2.5l5.248-3.062A.5.5 0 0 1 22 7.87v8.196" />
      <path d="M16 16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2" />
      <path d="m2 2 20 20" />
    </>
  ),
  putar: <path d="M6 3.5v17a.5.5 0 0 0 .77.42l13.2-8.5a.5.5 0 0 0 0-.84L6.77 3.08A.5.5 0 0 0 6 3.5Z" />,
  jeda: (
    <>
      <rect x="14" y="4" width="4" height="16" rx="1" />
      <rect x="6" y="4" width="4" height="16" rx="1" />
    </>
  ),
  'layar-penuh': (
    <>
      <path d="M8 3H5a2 2 0 0 0-2 2v3" />
      <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
      <path d="M3 16v3a2 2 0 0 0 2 2h3" />
      <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
    </>
  ),
  foto: (
    <>
      <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
      <circle cx="12" cy="13" r="3" />
    </>
  ),
  'muat-ulang': (
    <>
      <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
      <path d="M8 16H3v5" />
    </>
  ),
  grid: (
    <>
      <rect width="7" height="7" x="3" y="3" rx="1" />
      <rect width="7" height="7" x="14" y="3" rx="1" />
      <rect width="7" height="7" x="14" y="14" rx="1" />
      <rect width="7" height="7" x="3" y="14" rx="1" />
    </>
  ),
  tunggal: <rect width="18" height="18" x="3" y="3" rx="2" />,
  peta: (
    <>
      <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" />
      <circle cx="12" cy="10" r="3" />
    </>
  ),
  peringatan: (
    <>
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </>
  ),
  jam: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 6v6l4 2" />
    </>
  ),
  bawah: <path d="m6 9 6 6 6-6" />,
  tutup: (
    <>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </>
  ),
} as const;

export type NamaIkonCctv = keyof typeof PATH;

export function IkonCctv({ nama, ukuran = 18 }: { nama: NamaIkonCctv; ukuran?: number }) {
  return (
    <svg className="ikon-garis" width={ukuran} height={ukuran} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATH[nama]}
    </svg>
  );
}

/* ---------- Jam global ---------- */

/** Waktu sekarang, diperbarui setiap detik. Dipakai jam WITA dan cap waktu di tiap kamera. */
export function useJam() {
  const [sekarang, setSekarang] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setSekarang(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return sekarang;
}

/* ---------- Badge status ---------- */

export type Fase = 'memuat' | 'live' | 'buffering' | 'offline';

const LABEL_FASE: Record<Fase, string> = { memuat: 'Menghubungkan', live: 'Live', buffering: 'Buffering', offline: 'Offline' };

export function BadgeSiaran({ fase, jeda = false }: { fase: Fase; jeda?: boolean }) {
  const dijeda = jeda && (fase === 'live' || fase === 'buffering');
  return (
    <span className={`siaran siaran--${dijeda ? 'jeda' : fase}`}>
      <span className="siaran__titik" aria-hidden="true" />
      {dijeda ? 'Dijeda' : LABEL_FASE[fase]}
    </span>
  );
}

export const STATUS_LOG: Record<StatusServer, { label: string; warna: 'hijau' | 'kuning' | 'merah' }> = {
  ONLINE: { label: 'Online', warna: 'hijau' },
  DEGRADED: { label: 'Lambat', warna: 'kuning' },
  OFFLINE: { label: 'Offline', warna: 'merah' },
};

/* ---------- Pemutar kamera ---------- */

const DUKUNG_HLS = typeof document !== 'undefined' && document.createElement('video').canPlayType('application/vnd.apple.mpegurl') !== '';

type FaseVideo = 'memuat' | 'live' | 'buffering' | 'galat';

interface LayarProps {
  kamera: Kamera;
  /** Hasil heartbeat dari server; undefined selama status pertama belum dimuat. */
  status?: StatusKamera;
  sekarang: Date;
  /** Naik setiap kali tombol "Muat Ulang" ditekan, memicu pemuatan ulang playlist HLS. */
  muatKe: number;
  /** Pakai sub-stream ber-bitrate rendah (HP). */
  sub: boolean;
  besar?: boolean;
  /** Urutan kartu, supaya kamera tidak tersambung serentak (lebih ringan bagi server stream). */
  urutan?: number;
  onBuka?: () => void;
}

export function LayarKamera({ kamera, status, sekarang, muatKe, sub, besar = false, urutan = 0, onBuka }: LayarProps) {
  const layar = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [percobaan, setPercobaan] = useState(0);
  const [tersambung, setTersambung] = useState(false);
  const [faseVideo, setFaseVideo] = useState<FaseVideo>('memuat');
  const [jeda, setJeda] = useState(false);
  const [beku, setBeku] = useState<Date | null>(null);
  const [hitung, setHitung] = useState(JEDA_SAMBUNG_ULANG);
  const [pesan, setPesan] = useState<string | null>(null);

  const url = alamatStream(kamera, sub);
  const serverMati = status?.status === 'OFFLINE';
  const kunci = `${muatKe}-${percobaan}`;

  // Setiap muat ulang: kembali ke tahap "menghubungkan".
  useEffect(() => {
    setTersambung(false);
    setFaseVideo('memuat');
    setJeda(false);
    setBeku(null);
    setHitung(JEDA_SAMBUNG_ULANG);
    const t = setTimeout(() => setTersambung(true), 700 + urutan * 250);
    return () => clearTimeout(t);
  }, [kunci, urutan]);

  let fase: Fase;
  if (!status || !tersambung) fase = 'memuat';
  else if (serverMati) fase = 'offline';
  else if (!url) fase = status.status === 'DEGRADED' ? 'buffering' : 'live';
  else if (!DUKUNG_HLS || faseVideo === 'galat') fase = 'offline';
  else if (faseVideo === 'memuat') fase = 'memuat';
  else fase = faseVideo === 'buffering' || status.status === 'DEGRADED' ? 'buffering' : 'live';

  const tidakDidukung = Boolean(url) && !DUKUNG_HLS && !serverMati;

  // Kamera terputus: hitung mundur lalu coba sambung ulang otomatis.
  useEffect(() => {
    if (fase !== 'offline' || tidakDidukung) return;
    const id = setInterval(() => setHitung((h) => h - 1), 1000);
    return () => clearInterval(id);
  }, [fase, tidakDidukung]);

  useEffect(() => {
    if (fase === 'offline' && hitung <= 0) setPercobaan((p) => p + 1);
  }, [fase, hitung]);

  useEffect(() => {
    if (!pesan) return;
    const t = setTimeout(() => setPesan(null), 3500);
    return () => clearTimeout(t);
  }, [pesan]);

  const tayang = fase === 'live' || fase === 'buffering';
  const adaVideo = Boolean(url) && DUKUNG_HLS && !serverMati;

  const henti = (event: MouseEvent) => event.stopPropagation();

  const putarJeda = (event: MouseEvent) => {
    henti(event);
    const v = video.current;
    if (v) {
      if (v.paused) void v.play().catch(() => setPesan('Tayangan tidak dapat diputar.'));
      else v.pause();
      return;
    }
    setBeku(jeda ? null : sekarang);
    setJeda(!jeda);
  };

  const ambilFoto = (event: MouseEvent) => {
    henti(event);
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const kanvas = document.createElement('canvas');
    kanvas.width = v.videoWidth;
    kanvas.height = v.videoHeight;
    kanvas.getContext('2d')?.drawImage(v, 0, 0);
    try {
      kanvas.toBlob((blob) => {
        if (!blob) return;
        const tautan = document.createElement('a');
        tautan.href = URL.createObjectURL(blob);
        tautan.download = `${kamera.kode}_${osdWita(new Date()).replace(/[: ]/g, '-')}.png`;
        tautan.click();
        setTimeout(() => URL.revokeObjectURL(tautan.href), 1000);
        setPesan('Tangkapan layar tersimpan.');
      }, 'image/png');
    } catch {
      setPesan('Tangkapan layar diblokir oleh server stream.');
    }
  };

  const layarPenuh = (event: MouseEvent) => {
    henti(event);
    const el = layar.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (el.requestFullscreen) void el.requestFullscreen();
    // Safari iPhone tidak mendukung layar penuh untuk elemen biasa, hanya untuk video.
    else (video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null)?.webkitEnterFullscreen?.();
  };

  const cobaLagi = (event: MouseEvent) => {
    henti(event);
    setPercobaan((p) => p + 1);
  };

  return (
    <div
      ref={layar}
      className={`layar layar--${fase}${besar ? ' layar--besar' : ''}${onBuka ? ' layar--bisa-buka' : ''}`}
      onClick={onBuka}
      title={onBuka ? `Buka detail ${kamera.nama}` : undefined}
    >
      {adaVideo && (
        <video
          key={kunci}
          ref={video}
          className="layar__video"
          src={url ?? undefined}
          muted
          autoPlay
          playsInline
          crossOrigin="anonymous"
          onLoadStart={() => setFaseVideo('memuat')}
          onPlaying={() => setFaseVideo('live')}
          onWaiting={() => setFaseVideo('buffering')}
          onStalled={() => setFaseVideo('buffering')}
          onError={() => setFaseVideo('galat')}
          onPause={() => setJeda(true)}
          onPlay={() => setJeda(false)}
        />
      )}

      {!url && fase !== 'offline' && (
        <div className="layar__contoh" aria-hidden="true">
          <IkonCctv nama="kamera" ukuran={besar ? 40 : 28} />
          <span>Pratinjau tampilan · stream kamera belum terhubung</span>
        </div>
      )}

      {fase === 'memuat' && (
        <div className="layar__keadaan layar__keadaan--memuat" role="status">
          <span className="pemuat pemuat--terang" aria-hidden="true" />
          <p>Menghubungkan ke server stream…</p>
        </div>
      )}

      {fase === 'offline' && (
        <div className="layar__keadaan layar__keadaan--offline" role="status">
          <span className="layar__ikon-mati">
            <IkonCctv nama="kamera-mati" ukuran={besar ? 32 : 24} />
          </span>
          {tidakDidukung ? (
            <>
              <p className="layar__judul-keadaan">Peramban belum mendukung tayangan ini</p>
              <p>Buka halaman ini dengan Chrome, Edge, atau Safari versi terbaru.</p>
            </>
          ) : (
            <>
              <p className="layar__judul-keadaan">Koneksi kamera sedang terputus</p>
              {status?.terakhir_aktif && <p>Terakhir aktif: {jamMenitWita(new Date(status.terakhir_aktif))} WITA</p>}
              <p className="layar__hitung">Menyambung ulang dalam {Math.max(hitung, 0)} detik…</p>
              <button type="button" className="btn btn--accent btn--small" onClick={cobaLagi}>
                <IkonCctv nama="muat-ulang" ukuran={14} />
                Coba Lagi
              </button>
            </>
          )}
        </div>
      )}

      {tayang && jeda && (
        <span className="layar__jeda" aria-hidden="true">
          <IkonCctv nama="jeda" ukuran={besar ? 36 : 26} />
        </span>
      )}

      <div className="layar__atas">
        <div className="layar__identitas">
          <span className={`zona zona--${kamera.zona}`}>{LABEL_ZONA[kamera.zona]}</span>
          <span className="layar__nama">{kamera.nama}</span>
        </div>
        <BadgeSiaran fase={fase} jeda={jeda} />
      </div>

      {tayang && (
        <div className="layar__bawah">
          <span className="layar__osd">{osdWita(beku ?? sekarang)} WITA</span>
          <div className="layar__tombol-grup">
            <button type="button" className="layar__tombol" onClick={putarJeda} aria-label={jeda ? 'Putar' : 'Jeda'} title={jeda ? 'Putar' : 'Jeda'}>
              <IkonCctv nama={jeda ? 'putar' : 'jeda'} ukuran={16} />
            </button>
            <button
              type="button"
              className="layar__tombol"
              onClick={ambilFoto}
              disabled={!adaVideo}
              aria-label="Ambil tangkapan layar"
              title={adaVideo ? 'Ambil tangkapan layar' : 'Tangkapan layar tersedia setelah stream kamera terhubung'}
            >
              <IkonCctv nama="foto" ukuran={16} />
            </button>
            <button type="button" className="layar__tombol" onClick={layarPenuh} aria-label="Layar penuh" title="Layar penuh">
              <IkonCctv nama="layar-penuh" ukuran={16} />
            </button>
          </div>
        </div>
      )}

      {pesan && (
        <p className="layar__pesan" role="status">
          {pesan}
        </p>
      )}
    </div>
  );
}

/* ---------- Modal detail kamera ---------- */

interface DetailProps {
  kamera: Kamera;
  status?: StatusKamera;
  log: LogStatus[];
  sekarang: Date;
  muatKe: number;
  onTutup: () => void;
}

function Bagian({ judul, children }: { judul: string; children: ReactNode }) {
  return (
    <section className="cctv-detail__bagian">
      <h3 className="cctv-detail__subjudul">{judul}</h3>
      {children}
    </section>
  );
}

export function DetailKamera({ kamera, status, log, sekarang, muatKe, onTutup }: DetailProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const riwayat = log.filter((l) => l.kode === kamera.kode).slice(0, 5);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) {
      el.showModal();
      el.querySelector<HTMLButtonElement>('.cctv-detail__tutup')?.focus();
    }
  }, []);

  return (
    <dialog
      ref={dialog}
      className="cctv-detail"
      aria-labelledby="cctv-detail-judul"
      onClose={onTutup}
      // Klik di luar kotak (pada latar gelap) menutup dialog.
      onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
    >
      <div className="cctv-detail__atas">
        <div className="cctv-detail__judul">
          <p className="overline">Titik pantau · {kamera.kode}</p>
          <h2 id="cctv-detail-judul" className="info-judul__teks">
            {kamera.nama}
          </h2>
        </div>
        <button type="button" className="penampil__tombol cctv-detail__tutup" onClick={() => dialog.current?.close()}>
          <IkonCctv nama="tutup" ukuran={16} />
          Tutup
        </button>
      </div>

      <div className="cctv-detail__isi">
        <div className="cctv-detail__utama">
          <LayarKamera kamera={kamera} status={status} sekarang={sekarang} muatKe={muatKe} sub={false} besar />
          <dl className="cctv-detail__teknis">
            <div>
              <dt>Kualitas</dt>
              <dd>
                {kamera.resolusi} · {kamera.fps} fps
              </dd>
            </div>
            <div>
              <dt>Latensi</dt>
              <dd>{status?.latensi_ms != null ? `${status.latensi_ms} ms` : '–'}</dd>
            </div>
            <div>
              <dt>Dicek</dt>
              <dd>{status ? `${jamWita(new Date(status.dicek))} WITA` : '–'}</dd>
            </div>
          </dl>
        </div>

        <aside className="cctv-detail__samping">
          <Bagian judul="Lokasi Titik Pantau">
            <p className="teks-sekunder">{kamera.alamat}</p>
            <a className="cctv-detail__peta" href={tautanPetaKamera(kamera)} target="_blank" rel="noreferrer">
              <IkonCctv nama="peta" ukuran={16} />
              Lihat di Google Maps
            </a>
          </Bagian>

          <div className="catatan cctv-detail__acuan">
            <span className="cctv-detail__acuan-ikon">
              <IkonCctv nama="peringatan" ukuran={18} />
            </span>
            <div>
              <p className="baris__judul">Acuan visual</p>
              <p className="tile__desc teks-sekunder">{kamera.acuan}</p>
            </div>
          </div>

          <Bagian judul="Riwayat Koneksi Terakhir">
            {riwayat.length === 0 ? (
              <p className="baris__meta">Belum ada catatan.</p>
            ) : (
              <ol className="riwayat-cctv">
                {riwayat.map((r) => (
                  <li key={r.id} className="riwayat-cctv__item">
                    <span className={`riwayat-cctv__titik riwayat-cctv__titik--${STATUS_LOG[r.status].warna}`} aria-hidden="true" />
                    <span className="riwayat-cctv__waktu">{jamWita(new Date(r.waktu))}</span>
                    <span className={`status status--${STATUS_LOG[r.status].warna}`}>{STATUS_LOG[r.status].label}</span>
                    <span className="riwayat-cctv__latensi">{r.latensi_ms != null ? `${r.latensi_ms} ms` : '–'}</span>
                  </li>
                ))}
              </ol>
            )}
            <p className="baris__meta">Dicatat otomatis oleh server setiap pengecekan heartbeat.</p>
          </Bagian>
        </aside>
      </div>
    </dialog>
  );
}
