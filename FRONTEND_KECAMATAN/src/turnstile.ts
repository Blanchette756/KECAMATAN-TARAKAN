/** Kotak captcha Cloudflare Turnstile. Skripnya dimuat hanya di halaman Masuk, dan hanya bila captcha diaktifkan. */

interface OpsiTurnstile {
  sitekey: string;
  callback: (token: string) => void;
  'expired-callback'?: () => void;
  'error-callback'?: () => void;
  theme?: 'light' | 'dark' | 'auto';
  language?: string;
  size?: 'normal' | 'flexible' | 'compact';
}

export interface Turnstile {
  render(tempat: HTMLElement, opsi: OpsiTurnstile): string;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let muat: Promise<Turnstile> | null = null;

export function muatTurnstile(): Promise<Turnstile> {
  muat ??= new Promise((resolve, reject) => {
    const skrip = document.createElement('script');
    skrip.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    skrip.async = true;
    skrip.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Pemeriksaan keamanan tidak tersedia')));
    skrip.onerror = () => {
      muat = null;
      skrip.remove();
      reject(new Error('Pemeriksaan keamanan gagal dimuat. Periksa koneksi internet lalu muat ulang halaman.'));
    };
    document.head.appendChild(skrip);
  });
  return muat;
}
