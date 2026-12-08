import { useCallback, useEffect, useRef, useState } from 'react';
import { DetailKamera, IkonCctv, infoStatusLog, LayarKamera, useJam } from '../components/cctv';
import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import { Button, PageBanner } from '../components/ui';
import {
  ambilStatusCctv,
  INTERVAL_PEMBARUAN,
  jamMenitWita,
  jamWita,
  KAMERA,
  tanggalWita,
  ZONA,
  type DataStatus,
  type Kamera,
  type StatusKamera,
  type Zona,
} from '../data/cctv';

type Filter = 'semua' | Zona;

const FILTER: { nilai: Filter; label: string }[] = [
  { nilai: 'semua', label: 'Semua Titik' },
  { nilai: 'pesisir', label: ZONA.pesisir },
  { nilai: 'banjir', label: 'Titik Rawan Banjir' },
];

const JUMLAH_LOG = 5;

/** HP memuat sub-stream ber-bitrate rendah supaya cepat terbuka di jaringan seluler. */
const pakaiSubStream = () => window.matchMedia('(max-width: 1099px)').matches;

export function Cctv() {
  const sekarang = useJam();
  const [data, setData] = useState<DataStatus | null>(null);
  const [berikutnya, setBerikutnya] = useState(() => Date.now() + INTERVAL_PEMBARUAN * 1000);
  const [filter, setFilter] = useState<Filter>('semua');
  const [tataLetak, setTataLetak] = useState<'grid' | 'tunggal'>('grid');
  const [muatKe, setMuatKe] = useState(0);
  const [detail, setDetail] = useState<string | null>(null);
  const [sub] = useState(pakaiSubStream);
  const [terlihat, setTerlihat] = useState(() => (typeof document === 'undefined' ? true : !document.hidden));
  const memperbarui = useRef(false);
  const terpasang = useRef(true);

  useEffect(() => {
    terpasang.current = true;
    return () => {
      terpasang.current = false;
    };
  }, []);

  const perbarui = useCallback(async () => {
    if (memperbarui.current) return;
    memperbarui.current = true;
    try {
      const hasil = await ambilStatusCctv();
      if (!terpasang.current) return;
      setData(hasil);
      setBerikutnya(Date.now() + INTERVAL_PEMBARUAN * 1000);
    } finally {
      memperbarui.current = false;
    }
  }, []);

  useEffect(() => {
    void perbarui();
  }, [perbarui]);

  useEffect(() => {
    const saatUbahTampil = () => setTerlihat(!document.hidden);
    document.addEventListener('visibilitychange', saatUbahTampil);
    return () => document.removeEventListener('visibilitychange', saatUbahTampil);
  }, []);

  const sisa = Math.max(0, Math.ceil((berikutnya - sekarang.getTime()) / 1000));

  // Pembaruan otomatis; ditunda selama tab tidak dilihat dan langsung berjalan lagi saat tab kembali dibuka.
  useEffect(() => {
    if (sisa === 0 && terlihat) void perbarui();
  }, [sisa, terlihat, perbarui]);

  const muatUlangSemua = () => {
    setMuatKe((k) => k + 1);
    void perbarui();
  };

  const statusDari = (kode: string): StatusKamera | undefined => data?.kamera.find((k) => k.kode === kode);
  const jumlahOnline = data ? data.kamera.filter((k) => k.status !== 'OFFLINE').length : null;
  const jumlahOffline = data ? data.kamera.filter((k) => k.status === 'OFFLINE').length : null;
  const jumlahFilter = (nilai: Filter) => (nilai === 'semua' ? KAMERA.length : KAMERA.filter((k) => k.zona === nilai).length);

  const tampil = filter === 'semua' ? KAMERA : KAMERA.filter((k) => k.zona === filter);
  const kameraDetail = KAMERA.find((k) => k.kode === detail);
  const log = data?.log.slice(0, JUMLAH_LOG) ?? [];
  const namaKamera = (kode: string) => KAMERA.find((k) => k.kode === kode)?.nama ?? kode;

  return (
    <>
      <SiteHeader aktif="CCTV" />
      <main>
        <PageBanner
          halaman="CCTV"
          overline="Pemantauan wilayah"
          judul="CCTV Live Kecamatan Tarakan Timur"
          deskripsi="Pantau kondisi jalan pesisir dan titik rawan banjir secara langsung. Status kamera diperbarui otomatis tanpa memuat ulang halaman."
        />

        <section className="cctv-status" aria-label="Ringkasan status sistem CCTV">
          <div className="cctv-jam">
            <p className="cctv-jam__label">
              <IkonCctv nama="jam" ukuran={14} />
              Waktu sekarang
            </p>
            <p className="cctv-jam__waktu">
              {jamWita(sekarang)}
              <span className="cctv-jam__zona">WITA</span>
            </p>
            <p className="cctv-jam__tanggal">{tanggalWita(sekarang)} · UTC+8</p>
          </div>

          <div className="cctv-kpi-grid">
            <div className="cctv-kpi">
              <p className="cctv-kpi__label">
                <IkonCctv nama="kamera" ukuran={16} />
                Kamera terdaftar
              </p>
              <p className="cctv-kpi__angka">{KAMERA.length}</p>
            </div>
            <div className="cctv-kpi cctv-kpi--online">
              <p className="cctv-kpi__label">
                <span className="cctv-titik cctv-titik--hijau" aria-hidden="true" />
                Online
              </p>
              <p className="cctv-kpi__angka">{jumlahOnline ?? '–'}</p>
            </div>
            <div className="cctv-kpi cctv-kpi--offline">
              <p className="cctv-kpi__label">
                <span className="cctv-titik cctv-titik--merah" aria-hidden="true" />
                Offline
              </p>
              <p className="cctv-kpi__angka">{jumlahOffline ?? '–'}</p>
            </div>
            <div className="cctv-kpi">
              <p className="cctv-kpi__label">
                <IkonCctv nama="muat-ulang" ukuran={16} />
                Interval pembaruan
              </p>
              <p className="cctv-kpi__angka">
                {INTERVAL_PEMBARUAN}
                <span className="cctv-kpi__satuan">detik</span>
              </p>
              <span className="cctv-kpi__progres" aria-hidden="true">
                <span style={{ width: `${(sisa / INTERVAL_PEMBARUAN) * 100}%` }} />
              </span>
            </div>
          </div>
        </section>

        <div className="toolbar cctv-toolbar">
          <div className="chips" role="group" aria-label="Filter zona kamera">
            {FILTER.map(({ nilai, label }) => (
              <button key={nilai} type="button" className={`chip${nilai === filter ? ' chip--selected' : ''}`} aria-pressed={nilai === filter} onClick={() => setFilter(nilai)}>
                {label}
                <span className="chip__jumlah">{jumlahFilter(nilai)}</span>
              </button>
            ))}
          </div>
          <div className="cctv-kontrol">
            <div className="segmen only-desktop" role="group" aria-label="Tata letak tayangan">
              <button type="button" className={`segmen__item${tataLetak === 'grid' ? ' segmen__item--aktif' : ''}`} aria-pressed={tataLetak === 'grid'} onClick={() => setTataLetak('grid')}>
                <IkonCctv nama="grid" ukuran={16} />
                Grid 2×2
              </button>
              <button type="button" className={`segmen__item${tataLetak === 'tunggal' ? ' segmen__item--aktif' : ''}`} aria-pressed={tataLetak === 'tunggal'} onClick={() => setTataLetak('tunggal')}>
                <IkonCctv nama="tunggal" ukuran={16} />1 Kolom
              </button>
            </div>
            <button type="button" className="btn btn--secondary btn--small cctv-muat-ulang" onClick={muatUlangSemua}>
              <IkonCctv nama="muat-ulang" ukuran={16} />
              Muat Ulang Semua
            </button>
          </div>
        </div>

        <section className={`cctv-grid cctv-grid--${tataLetak}`} aria-label="Tayangan kamera">
          {tampil.map((kamera, urutan) => (
            <KartuKamera
              key={kamera.kode}
              kamera={kamera}
              status={statusDari(kamera.kode)}
              sekarang={sekarang}
              muatKe={muatKe}
              sub={sub}
              urutan={urutan}
              ditunda={detail !== null}
              onBuka={() => setDetail(kamera.kode)}
              onPeriksaUlang={() => void perbarui()}
            />
          ))}
        </section>

        <section className="cctv-bawah">
          <details className="kartu kartu--tabel cctv-log" open>
            <summary className="cctv-log__judul">
              <span className="cctv-log__teks">
                <span className="tile__title">Log Status Koneksi Terkini</span>
                <span className="baris__meta">
                  {JUMLAH_LOG} catatan terakhir · dicatat otomatis setiap {INTERVAL_PEMBARUAN} detik
                </span>
              </span>
              <span className="cctv-log__panah">
                <IkonCctv nama="bawah" ukuran={18} />
              </span>
            </summary>
            <div className="cctv-log__gulir">
              <table className="tabel-admin cctv-log__tabel">
                <thead>
                  <tr>
                    <th scope="col">Waktu (WITA)</th>
                    <th scope="col">Kode Kamera</th>
                    <th scope="col" className="only-desktop">
                      Lokasi
                    </th>
                    <th scope="col">Status</th>
                    <th scope="col" className="cctv-log__angka">
                      Latensi (ms)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {log.length === 0 && (
                    <tr>
                      <td colSpan={5} className="tabel-kosong">
                        {data ? 'Belum ada catatan.' : 'Memuat log…'}
                      </td>
                    </tr>
                  )}
                  {log.map((baris, indeks) => {
                    const info = infoStatusLog(baris.status);
                    return (
                      <tr key={baris.id ?? `${baris.kode}-${indeks}`}>
                        <td className="cctv-log__waktu">{jamWita(baris.waktu)}</td>
                        <td className="tabel-admin__kode">{baris.kode}</td>
                        <td className="only-desktop">{namaKamera(baris.kode)}</td>
                        <td>
                          <span className={`status status--${info.warna}`}>{info.label}</span>
                        </td>
                        <td className="cctv-log__angka">{baris.latensi_ms ?? '–'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {data?.contoh && <p className="cctv-log__catatan">Data contoh — layanan status CCTV di server belum tersambung.</p>}
          </details>

          <aside className="cctv-info">
            <p className="overline overline--accent">Informasi operasional</p>
            <h2 className="tile__title">Tayangan memiliki jeda ±5–8 detik</h2>
            <p className="cctv-info__teks">
              Protokol streaming HLS mengirim video per potongan, sehingga gambar wajar sedikit tertinggal dari jam di atas. Status kamera diperiksa server setiap {INTERVAL_PEMBARUAN} detik.
            </p>
            <div className="cctv-info__garis" />
            <p className="cctv-info__teks">
              <strong>Melihat genangan atau kondisi darurat banjir?</strong> Laporkan agar segera ditindaklanjuti petugas kecamatan.
            </p>
            <Button label="Lapor Genangan" style="accent" arrow href="/kontak" className="cctv-info__tombol" />
          </aside>
        </section>
      </main>
      <SiteFooter />

      {kameraDetail && (
        <DetailKamera
          kamera={kameraDetail}
          status={statusDari(kameraDetail.kode)}
          log={data?.log ?? []}
          sekarang={sekarang}
          muatKe={muatKe}
          onPeriksaUlang={() => void perbarui()}
          onTutup={() => setDetail(null)}
        />
      )}
    </>
  );
}

interface KartuProps {
  kamera: Kamera;
  status?: StatusKamera;
  sekarang: Date;
  muatKe: number;
  sub: boolean;
  urutan: number;
  ditunda: boolean;
  onBuka: () => void;
  onPeriksaUlang: () => void;
}

function KartuKamera({ kamera, status, sekarang, muatKe, sub, urutan, ditunda, onBuka, onPeriksaUlang }: KartuProps) {
  const mati = status?.status === 'OFFLINE';
  const waktuCek = status ? jamMenitWita(status.dicek) : null;
  return (
    <article className={`kamera${mati ? ' kamera--mati' : ''}`}>
      <LayarKamera
        kamera={kamera}
        status={status}
        sekarang={sekarang}
        muatKe={muatKe}
        sub={sub}
        urutan={urutan}
        ditunda={ditunda}
        onBuka={onBuka}
        onPeriksaUlang={onPeriksaUlang}
      />
      <div className="kamera__kaki">
        <div className="kamera__meta">
          <p className="kamera__kode">{kamera.kode}</p>
          <p className="baris__meta">
            {sub ? `${kamera.resolusiSub} sub-stream` : kamera.resolusi} · {kamera.fps} fps
          </p>
        </div>
        <div className="kamera__cek">
          <p className="baris__meta">{status ? (status.latensi_ms != null ? `Latensi ${status.latensi_ms} ms` : 'Tidak merespons') : 'Memeriksa…'}</p>
          <p className="baris__meta">{status ? (waktuCek && waktuCek !== '–' ? `Dicek ${waktuCek} WITA` : 'Dicek –') : '\u00a0'}</p>
        </div>
        <button type="button" className="link link--button kamera__detail" onClick={onBuka} aria-label={`Lihat detail ${kamera.nama}`}>
          Detail
        </button>
      </div>
    </article>
  );
}
