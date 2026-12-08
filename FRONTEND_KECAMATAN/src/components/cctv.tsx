import type Hls from 'hls.js';
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import {
  alamatStream,
  INTERVAL_PEMBARUAN,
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
    const perbaruiJam = () => setSekarang(new Date());
    const id = setInterval(perbaruiJam, 1000);
    const saatTampil = () => {
      if (!document.hidden) perbaruiJam();
    };
    document.addEventListener('visibilitychange', saatTampil);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', saatTampil);
    };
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

const STATUS_LOG_BAKU = { label: 'Tidak diketahui', warna: 'kuning' as const };

export function infoStatusLog(status: unknown): { label: string; warna: 'hijau' | 'kuning' | 'merah' } {
  if (typeof status === 'string' && Object.prototype.hasOwnProperty.call(STATUS_LOG, status)) {
    return STATUS_LOG[status as StatusServer];
  }
  return STATUS_LOG_BAKU;
}

/* ---------- Pemutar kamera ---------- */

type ModulHls = (typeof import('hls.js'))['default'];

const DUKUNG_HLS_NATIF = typeof document !== 'undefined' && document.createElement('video').canPlayType('application/vnd.apple.mpegurl') !== '';
const DUKUNG_MSE = typeof window !== 'undefined' && ('MediaSource' in window || 'ManagedMediaSource' in window);

let janjiHls: Promise<ModulHls> | null = null;
function muatHls(): Promise<ModulHls> {
  if (!janjiHls) {
    janjiHls = import('hls.js')
      .then((m) => m.default)
      .catch((err) => {
        janjiHls = null;
        throw err;
      });
  }
  return janjiHls;
}

type DokumenLayarPenuh = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type ElemenLayarPenuh = HTMLDivElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};
type VideoLayarPenuh = HTMLVideoElement & {
  webkitEnterFullscreen?: () => void;
};

const elemenLayarPenuh = () => document.fullscreenElement ?? (document as DokumenLayarPenuh).webkitFullscreenElement ?? null;

/** Mengambil nama galat termasuk DOMException pada browser lama yang tidak mewarisi Error. */
const namaGalat = (err: unknown) => (typeof err === 'object' && err !== null && 'name' in err ? String((err as { name?: unknown }).name) : '');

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
  /** true saat modal detail terbuka sehingga stream di grid berhenti memutar agar tidak ganda. */
  ditunda?: boolean;
  onBuka?: () => void;
  /** Meminta pemeriksaan status terbaru ke server ketika kamera berstatus OFFLINE. */
  onPeriksaUlang?: () => void;
}

export function LayarKamera({ kamera, status, sekarang, muatKe, sub, besar = false, urutan = 0, ditunda = false, onBuka, onPeriksaUlang }: LayarProps) {
  const layar = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const urutanRef = useRef(urutan);
  urutanRef.current = urutan;
  const ditundaRef = useRef(ditunda);
  ditundaRef.current = ditunda;
  const perluKeLiveRef = useRef(false);
  const timerSinkronLiveRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lepasUlangNatifRef = useRef<(() => void) | null>(null);

  const [percobaan, setPercobaan] = useState(0);
  const [hlsDidukung, setHlsDidukung] = useState(() => DUKUNG_MSE || DUKUNG_HLS_NATIF);
  const [faseVideo, setFaseVideo] = useState<FaseVideo>('memuat');
  const [jeda, setJeda] = useState(false);
  const [autoplayDiblokir, setAutoplayDiblokir] = useState(false);
  const [beku, setBeku] = useState<Date | null>(null);
  const [hitung, setHitung] = useState(JEDA_SAMBUNG_ULANG);
  const [pesan, setPesan] = useState<string | null>(null);

  const jedaRef = useRef(jeda);
  jedaRef.current = jeda;
  const bekuRef = useRef(beku);
  bekuRef.current = beku;

  const url = alamatStream(kamera, sub);
  const serverMati = status?.status === 'OFFLINE';
  const kunci = `${muatKe}-${percobaan}`;
  const tandaSambung = `${kunci}|${url ?? ''}`;
  const [kunciSiap, setKunciSiap] = useState<string | null>(null);
  const tersambung = kunciSiap === tandaSambung;

  // Setiap muat ulang atau alamat stream berubah: kembali ke tahap "menghubungkan".
  // Tidak bergantung pada `urutan` agar ganti filter zona tidak memutus tayangan yang sedang berjalan.
  useEffect(() => {
    setFaseVideo('memuat');
    setJeda(false);
    setAutoplayDiblokir(false);
    setBeku(null);
    setHitung(JEDA_SAMBUNG_ULANG);
    const t = setTimeout(() => setKunciSiap(tandaSambung), 700 + urutanRef.current * 250);
    return () => clearTimeout(t);
  }, [tandaSambung]);

  const tidakDidukung = Boolean(url) && !hlsDidukung;
  const adaVideo = Boolean(url) && hlsDidukung && !serverMati;
  const aktifPutarVideo = adaVideo && tersambung && !ditunda;

  // Hubungkan pemutar HLS (hls.js untuk Chrome/Edge/Firefox, native HLS untuk Safari lama/iOS).
  useEffect(() => {
    const v = video.current;
    if (!aktifPutarVideo || !url || !v) return;

    let batal = false;
    let percobaanMedia = 0;
    setFaseVideo('memuat');
    setAutoplayDiblokir(false);
    setJeda(false);
    setBeku(null);

    const tandaiAutoplayDiblokir = () => {
      hlsRef.current?.stopLoad();
      setAutoplayDiblokir(true);
      setJeda(true);
      setBeku((lama) => lama ?? new Date());
      setFaseVideo('live');
    };

    const cobaPutar = () => {
      if (batal) return;
      const hasil = v.play();
      if (hasil && typeof hasil.catch === 'function') {
        hasil.catch((err: unknown) => {
          if (batal) return;
          if (namaGalat(err) === 'NotAllowedError') tandaiAutoplayDiblokir();
        });
      }
    };

    const pasangNatif = () => {
      if (batal) return undefined;
      v.src = url;
      v.load();
      const saatSiap = () => cobaPutar();
      const saatTertunda = () => {
        if (!batal && v.paused && !jedaRef.current) cobaPutar();
      };
      v.addEventListener('loadedmetadata', saatSiap, { once: true });
      v.addEventListener('suspend', saatTertunda, { once: true });
      // Safari iOS Low Power Mode dapat menunda preload sebelum loadedmetadata; uji play langsung agar tombol Putar segera tampil.
      cobaPutar();
      return () => {
        v.removeEventListener('loadedmetadata', saatSiap);
        v.removeEventListener('suspend', saatTertunda);
      };
    };

    let lepasNatif: (() => void) | undefined;

    if (DUKUNG_MSE) {
      muatHls()
        .then((HlsCtor) => {
          if (batal) return;
          if (!HlsCtor.isSupported()) {
            if (DUKUNG_HLS_NATIF) lepasNatif = pasangNatif();
            else setHlsDidukung(false);
            return;
          }
          const hls = new HlsCtor({
            lowLatencyMode: true,
            liveSyncDurationCount: 3,
            liveMaxLatencyDurationCount: 6,
            enableWorker: true,
          });
          hlsRef.current = hls;

          hls.on(HlsCtor.Events.MANIFEST_PARSED, () => {
            if (!batal) cobaPutar();
          });

          hls.on(HlsCtor.Events.LEVEL_UPDATED, () => {
            if (batal || !perluKeLiveRef.current) return;
            const posisiLive = hls.liveSyncPosition;
            if (posisiLive != null && Number.isFinite(posisiLive) && posisiLive > v.currentTime + 2) {
              v.currentTime = posisiLive;
            }
            perluKeLiveRef.current = false;
            if (timerSinkronLiveRef.current !== null) {
              clearTimeout(timerSinkronLiveRef.current);
              timerSinkronLiveRef.current = null;
            }
            if (!v.paused && v.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
              setFaseVideo('live');
            }
          });

          hls.on(HlsCtor.Events.ERROR, (_event, data) => {
            if (batal || !data.fatal) return;
            if (data.type === HlsCtor.ErrorTypes.MEDIA_ERROR && percobaanMedia < 1) {
              percobaanMedia += 1;
              hls.recoverMediaError();
              return;
            }
            hls.destroy();
            if (hlsRef.current === hls) hlsRef.current = null;
            setFaseVideo('galat');
          });

          hls.loadSource(url);
          hls.attachMedia(v);
        })
        .catch(() => {
          if (batal) return;
          if (DUKUNG_HLS_NATIF) lepasNatif = pasangNatif();
          else setFaseVideo('galat');
        });
    } else if (DUKUNG_HLS_NATIF) {
      lepasNatif = pasangNatif();
    } else {
      setHlsDidukung(false);
    }

    return () => {
      batal = true;
      perluKeLiveRef.current = false;
      if (timerSinkronLiveRef.current !== null) {
        clearTimeout(timerSinkronLiveRef.current);
        timerSinkronLiveRef.current = null;
      }
      lepasUlangNatifRef.current?.();
      lepasUlangNatifRef.current = null;
      lepasNatif?.();
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      v.pause();
      v.removeAttribute('src');
      v.load();
    };
  }, [aktifPutarVideo, url, kunci]);

  let fase: Fase;
  if (!status || !tersambung) fase = 'memuat';
  else if (serverMati) fase = 'offline';
  else if (!url) fase = status.status === 'DEGRADED' ? 'buffering' : 'live';
  else if (tidakDidukung || faseVideo === 'galat') fase = 'offline';
  else if (ditunda) fase = 'live';
  else if (faseVideo === 'memuat') fase = 'memuat';
  else fase = faseVideo === 'buffering' || status.status === 'DEGRADED' ? 'buffering' : 'live';

  // Hitung mundur sambung ulang hanya ketika stream HLS gagal dimuat (bukan saat server melaporkan OFFLINE).
  const bisaSambungUlang = fase === 'offline' && !serverMati && !tidakDidukung && !ditunda && Boolean(url);

  useEffect(() => {
    if (!bisaSambungUlang) return;
    setHitung(JEDA_SAMBUNG_ULANG);
    const id = setInterval(() => setHitung((h) => h - 1), 1000);
    return () => clearInterval(id);
  }, [bisaSambungUlang]);

  useEffect(() => {
    if (bisaSambungUlang && hitung <= 0) setPercobaan((p) => p + 1);
  }, [bisaSambungUlang, hitung]);

  useEffect(() => {
    if (!pesan) return;
    const t = setTimeout(() => setPesan(null), 3500);
    return () => clearTimeout(t);
  }, [pesan]);

  const tayang = fase === 'live' || fase === 'buffering';

  const henti = (event: MouseEvent) => event.stopPropagation();

  const klikLayar = () => {
    const fs = elemenLayarPenuh();
    if (!onBuka || (fs && (fs === layar.current || layar.current?.contains(fs)))) return;
    onBuka();
  };

  const putarJeda = (event: MouseEvent) => {
    henti(event);
    const v = video.current;
    if (v && adaVideo) {
      if (v.paused) {
        const hls = hlsRef.current;
        const lamaJedaMs = bekuRef.current ? Date.now() - bekuRef.current.getTime() : 0;
        const perluSinkronLive = lamaJedaMs > 3000 || autoplayDiblokir;
        setAutoplayDiblokir(false);
        if (hls) {
          // Lompat ke tepi live agar tidak memutar buffer lama dengan label LIVE.
          if (perluSinkronLive) {
            perluKeLiveRef.current = true;
            setFaseVideo('buffering');
            if (timerSinkronLiveRef.current !== null) clearTimeout(timerSinkronLiveRef.current);
            timerSinkronLiveRef.current = setTimeout(() => {
              timerSinkronLiveRef.current = null;
              perluKeLiveRef.current = false;
              if (video.current && !video.current.paused) setFaseVideo('live');
            }, 4000);
          }
          hls.startLoad(-1);
          if (hls.liveSyncPosition != null && Number.isFinite(hls.liveSyncPosition) && hls.liveSyncPosition > v.currentTime + 2) {
            v.currentTime = hls.liveSyncPosition;
          } else if (!perluSinkronLive && v.seekable.length > 0) {
            const ujung = v.seekable.end(v.seekable.length - 1);
            if (Number.isFinite(ujung) && ujung > v.currentTime + 2) v.currentTime = Math.max(0, ujung - 1);
          }
          void Promise.resolve(v.play()).catch((err: unknown) => {
            if (namaGalat(err) === 'AbortError') return;
            perluKeLiveRef.current = false;
            setJeda(true);
            setBeku((lama) => lama ?? new Date());
            setFaseVideo('live');
            if (namaGalat(err) === 'NotAllowedError') setAutoplayDiblokir(true);
            else setPesan('Tayangan tidak dapat diputar.');
          });
        } else if (url && lamaJedaMs > 4000) {
          // Safari native HLS: muat ulang playlist live jika dijeda lama agar langsung ke tayangan terkini.
          lepasUlangNatifRef.current?.();
          setFaseVideo('memuat');
          const cobaPutarUlang = () => {
            void Promise.resolve(v.play()).catch((err: unknown) => {
              if (namaGalat(err) === 'AbortError') return;
              setJeda(true);
              setBeku((lama) => lama ?? new Date());
              setFaseVideo('live');
              if (namaGalat(err) === 'NotAllowedError') setAutoplayDiblokir(true);
              else setPesan('Tayangan tidak dapat diputar.');
            });
          };
          v.addEventListener('loadedmetadata', cobaPutarUlang, { once: true });
          lepasUlangNatifRef.current = () => v.removeEventListener('loadedmetadata', cobaPutarUlang);
          v.src = url;
          v.load();
          cobaPutarUlang();
        } else {
          if (v.seekable.length > 0) {
            const ujung = v.seekable.end(v.seekable.length - 1);
            if (Number.isFinite(ujung) && ujung > v.currentTime + 2) v.currentTime = Math.max(0, ujung - 1);
          }
          void Promise.resolve(v.play()).catch((err: unknown) => {
            if (namaGalat(err) === 'AbortError') return;
            setJeda(true);
            setBeku((lama) => lama ?? new Date());
            setFaseVideo('live');
            if (namaGalat(err) === 'NotAllowedError') setAutoplayDiblokir(true);
            else setPesan('Tayangan tidak dapat diputar.');
          });
        }
      } else {
        v.pause();
        hlsRef.current?.stopLoad();
      }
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
    const ctx = kanvas.getContext('2d');
    if (!ctx) {
      setPesan('Gagal membuat tangkapan layar.');
      return;
    }
    try {
      ctx.drawImage(v, 0, 0);
      kanvas.toBlob((blob) => {
        if (!blob) {
          setPesan('Gagal membuat tangkapan layar.');
          return;
        }
        const tautanUrl = URL.createObjectURL(blob);
        const tautan = document.createElement('a');
        tautan.href = tautanUrl;
        tautan.download = `${kamera.kode}_${osdWita(new Date()).replace(/[: ]/g, '-')}.png`;
        document.body.appendChild(tautan);
        tautan.click();
        tautan.remove();
        // Beri waktu browser memulai unduhan sebelum alamat blob dilepas.
        setTimeout(() => URL.revokeObjectURL(tautanUrl), 60_000);
        setPesan('Tangkapan layar tersimpan.');
      }, 'image/png');
    } catch {
      setPesan('Tangkapan layar diblokir oleh server stream.');
    }
  };

  const layarPenuh = (event: MouseEvent) => {
    henti(event);
    const el = layar.current as ElemenLayarPenuh | null;
    if (!el) return;
    const doc = document as DokumenLayarPenuh;
    const tanganiGagal = () => setPesan('Layar penuh tidak tersedia di peramban ini.');
    try {
      if (elemenLayarPenuh()) {
        if (doc.exitFullscreen) void Promise.resolve(doc.exitFullscreen()).catch(tanganiGagal);
        else if (doc.webkitExitFullscreen) void Promise.resolve(doc.webkitExitFullscreen()).catch(tanganiGagal);
      } else if (el.requestFullscreen) {
        void Promise.resolve(el.requestFullscreen()).catch(tanganiGagal);
      } else if (el.webkitRequestFullscreen) {
        void Promise.resolve(el.webkitRequestFullscreen()).catch(tanganiGagal);
      } else {
        // Safari iPhone tidak mendukung layar penuh untuk elemen biasa, hanya untuk video.
        const vid = video.current as VideoLayarPenuh | null;
        if (vid?.webkitEnterFullscreen) vid.webkitEnterFullscreen();
        else tanganiGagal();
      }
    } catch {
      tanganiGagal();
    }
  };

  const cobaLagi = (event: MouseEvent) => {
    henti(event);
    setPercobaan((p) => p + 1);
  };

  const periksaUlang = (event: MouseEvent) => {
    henti(event);
    onPeriksaUlang?.();
  };

  return (
    <div
      ref={layar}
      className={`layar layar--${fase}${besar ? ' layar--besar' : ''}${onBuka ? ' layar--bisa-buka' : ''}`}
      onClick={klikLayar}
      title={onBuka ? `Buka detail ${kamera.nama}` : undefined}
    >
      {adaVideo && (
        <video
          key={kunci}
          ref={video}
          className="layar__video"
          muted
          autoPlay
          playsInline
          onPlaying={() => {
            setFaseVideo(perluKeLiveRef.current ? 'buffering' : 'live');
            setAutoplayDiblokir(false);
            setJeda(false);
            setBeku(null);
          }}
          onWaiting={() => {
            if (!video.current?.paused) setFaseVideo('buffering');
          }}
          onStalled={() => {
            const v = video.current;
            if (v && !v.paused && v.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
              setFaseVideo('buffering');
            }
          }}
          onTimeUpdate={() => {
            const v = video.current;
            if (v && !v.paused && !perluKeLiveRef.current && v.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
              setFaseVideo((f) => (f === 'buffering' || f === 'memuat' ? 'live' : f));
            }
          }}
          onCanPlay={() => {
            const v = video.current;
            if (!v) return;
            if (!v.paused) {
              if (!perluKeLiveRef.current) setFaseVideo((f) => (f === 'buffering' || f === 'memuat' ? 'live' : f));
            } else if (!jedaRef.current && !ditundaRef.current && faseVideo === 'memuat') {
              // Safari iOS Low Power Mode bisa berhenti di canplay tanpa memicu playing.
              void Promise.resolve(v.play()).catch((err: unknown) => {
                if (namaGalat(err) === 'NotAllowedError') {
                  hlsRef.current?.stopLoad();
                  setAutoplayDiblokir(true);
                  setJeda(true);
                  setBeku((lama) => lama ?? new Date());
                  setFaseVideo('live');
                }
              });
            }
          }}
          onError={() => {
            if (aktifPutarVideo && !hlsRef.current) setFaseVideo('galat');
          }}
          onPause={() => {
            if (!ditundaRef.current) {
              setJeda(true);
              setBeku((lama) => lama ?? new Date());
            }
          }}
          onPlay={() => {
            setJeda(false);
            setBeku(null);
            setAutoplayDiblokir(false);
          }}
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
        <div className="layar__keadaan layar__keadaan--offline">
          <span className="layar__ikon-mati">
            <IkonCctv nama="kamera-mati" ukuran={besar ? 32 : 24} />
          </span>
          {serverMati ? (
            <>
              <p className="layar__judul-keadaan" role="status">
                Koneksi kamera sedang terputus
              </p>
              {status?.terakhir_aktif && jamMenitWita(status.terakhir_aktif) !== '–' && <p>Terakhir aktif: {jamMenitWita(status.terakhir_aktif)} WITA</p>}
              <p>Status diperiksa otomatis setiap {INTERVAL_PEMBARUAN} detik.</p>
              {onPeriksaUlang && (
                <button type="button" className="btn btn--accent btn--small" onClick={periksaUlang}>
                  <IkonCctv nama="muat-ulang" ukuran={14} />
                  Periksa Sekarang
                </button>
              )}
            </>
          ) : tidakDidukung ? (
            <>
              <p className="layar__judul-keadaan" role="status">
                Peramban belum mendukung tayangan ini
              </p>
              <p>Buka halaman ini dengan Chrome, Edge, Firefox, atau Safari versi terbaru.</p>
            </>
          ) : (
            <>
              <p className="layar__judul-keadaan" role="status">
                Tayangan kamera gagal dimuat
              </p>
              <p className="layar__hitung" aria-live="off">
                Menyambung ulang dalam {Math.max(hitung, 0)} detik…
              </p>
              <button type="button" className="btn btn--accent btn--small" onClick={cobaLagi}>
                <IkonCctv nama="muat-ulang" ukuran={14} />
                Coba Lagi
              </button>
            </>
          )}
        </div>
      )}

      {tayang && jeda && (
        <button
          type="button"
          className={`layar__jeda${autoplayDiblokir ? ' layar__jeda--manual' : ''}`}
          onClick={putarJeda}
          aria-label={`Putar tayangan ${kamera.nama}`}
        >
          <IkonCctv nama="putar" ukuran={besar ? 36 : 26} />
          {autoplayDiblokir && <span>Ketuk untuk memutar</span>}
        </button>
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
  onPeriksaUlang: () => void;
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

export function DetailKamera({ kamera, status, log, sekarang, muatKe, onPeriksaUlang, onTutup }: DetailProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const riwayat = log.filter((l) => l.kode === kamera.kode).slice(0, 5);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) {
      el.showModal();
      el.querySelector<HTMLButtonElement>('.cctv-detail__tutup')?.focus();
    }
  }, []);

  // Hanya tutup saat klik benar-benar di luar kotak dialog (::backdrop), bukan pada scrollbar atau ruang kosong di dalam modal.
  const klikLatar = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target !== event.currentTarget || event.detail === 0) return;
    const kotak = event.currentTarget.getBoundingClientRect();
    const diLuar = event.clientX < kotak.left || event.clientX > kotak.right || event.clientY < kotak.top || event.clientY > kotak.bottom;
    if (diLuar) dialog.current?.close();
  };

  return (
    <dialog ref={dialog} className="cctv-detail" aria-labelledby="cctv-detail-judul" onClose={onTutup} onClick={klikLatar}>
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
          <LayarKamera kamera={kamera} status={status} sekarang={sekarang} muatKe={muatKe} sub={false} besar onPeriksaUlang={onPeriksaUlang} />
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
              <dd>{status && jamWita(status.dicek) !== '–' ? `${jamWita(status.dicek)} WITA` : '–'}</dd>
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
                {riwayat.map((r, indeks) => {
                  const info = infoStatusLog(r.status);
                  return (
                    <li key={r.id ?? `${r.kode}-${indeks}`} className="riwayat-cctv__item">
                      <span className={`riwayat-cctv__titik riwayat-cctv__titik--${info.warna}`} aria-hidden="true" />
                      <span className="riwayat-cctv__waktu">{jamWita(r.waktu)}</span>
                      <span className={`status status--${info.warna}`}>{info.label}</span>
                      <span className="riwayat-cctv__latensi">{r.latensi_ms != null ? `${r.latensi_ms} ms` : '–'}</span>
                    </li>
                  );
                })}
              </ol>
            )}
            <p className="baris__meta">Dicatat otomatis oleh server setiap pengecekan heartbeat.</p>
          </Bagian>
        </aside>
      </div>
    </dialog>
  );
}
