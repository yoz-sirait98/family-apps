import type { Component } from 'vue'
import {
  CalendarDays,
  ChefHat,
  Dumbbell,
  HeartPulse,
  House,
  Palette,
  Settings,
  ShoppingBasket,
  Stethoscope,
  TrainFront
} from 'lucide-vue-next'

export type ModuleTone = 'peach' | 'mint' | 'lavender' | 'butter' | 'rose' | 'sky'

export interface AppModule {
  key: string
  title: string
  description: string
  icon: Component
  route: string
  tone: ModuleTone
  /** Label pendek untuk bilah navigasi bawah; memakai title bila kosong. */
  navLabel?: string
  /** false = tetap tampil di Beranda, tetapi tidak masuk bilah bawah (batas 5 item di 320px). */
  inBottomNav?: boolean
  /** false = tampil sebagai "Segera hadir", tidak bisa dibuka */
  enabled: boolean
}

export interface NavItem {
  key: string
  label: string
  icon: Component
  route: string
}

/** Tambah modul baru cukup dengan satu entri di sini (plus route-nya). */
export const modules: AppModule[] = [
  {
    key: 'recipes',
    title: 'Resep',
    description: 'Simpan masakan favorit keluarga.',
    icon: ChefHat,
    route: '/recipes',
    tone: 'peach',
    enabled: true
  },
  {
    key: 'workout',
    title: 'Workout',
    description: 'Susun latihan dan pantau kemajuannya.',
    icon: Dumbbell,
    route: '/workout',
    tone: 'mint',
    enabled: true
  },
  {
    key: 'cycle',
    title: 'Siklus Haid',
    description: 'Catat haid, gejala, dan perkiraan siklus berikutnya.',
    icon: HeartPulse,
    route: '/cycle',
    tone: 'rose',
    navLabel: 'Siklus',
    enabled: true
  },
  {
    key: 'health',
    title: 'Kesehatan',
    description: 'Simpan imunisasi, obat, pengukuran, dan kunjungan.',
    icon: Stethoscope,
    route: '/health',
    tone: 'lavender',
    navLabel: 'Kesehatan',
    // Bilah bawah sudah memuat lima item; modul ini dibuka dari kartu Beranda.
    inBottomNav: false,
    enabled: true
  },
  {
    key: 'shopping',
    title: 'Daftar Belanja',
    description: 'Susun belanjaan per toko, perkiraan harga, dan stok kulkas.',
    icon: ShoppingBasket,
    route: '/shopping',
    tone: 'butter',
    navLabel: 'Belanja',
    // Bilah bawah dibatasi lima item di layar 320px; dibuka dari Beranda dan area Dapur.
    inBottomNav: false,
    enabled: true
  },
  {
    key: 'krl',
    title: 'Kereta KRL',
    description: 'Cari jadwal, lihat rute, dan simpan perjalanan Commuter Line.',
    icon: TrainFront,
    route: '/krl',
    tone: 'sky',
    // Bilah bawah dibatasi lima item di layar 320px; dibuka dari kartu Beranda.
    inBottomNav: false,
    enabled: true
  },
  {
    key: 'makeup',
    title: 'Koleksi Makeup',
    description: 'Catat kedaluwarsa, batas pakai 12M setelah dibuka, dan scan foto produk.',
    icon: Palette,
    route: '/makeup',
    tone: 'rose',
    // Bilah bawah dibatasi lima item di layar 320px; dibuka dari kartu Beranda.
    inBottomNav: false,
    enabled: true
  },
  {
    key: 'calendar',
    title: 'Kalender Keluarga',
    description: 'Catat hari-hari penting bersama.',
    icon: CalendarDays,
    route: '/calendar',
    tone: 'lavender',
    enabled: false
  }
]

export const homeNavItem: NavItem = { key: 'home', label: 'Beranda', icon: House, route: '/' }
// Label pendek agar lima item bilah bawah tetap terbaca di layar 320px.
export const settingsNavItem: NavItem = { key: 'settings', label: 'Setelan', icon: Settings, route: '/settings' }

/**
 * Bilah bawah: Beranda, modul aktif yang ditandai masuk bilah, Pengaturan.
 * Muat paling banyak 5 item di layar 320px; modul yang tidak masuk bilah tetap tersedia di Beranda.
 */
export const navItems: NavItem[] = [
  homeNavItem,
  ...modules
    .filter((m) => m.enabled && m.inBottomNav !== false)
    .map((m) => ({ key: m.key, label: m.navLabel ?? m.title, icon: m.icon, route: m.route })),
  settingsNavItem
]

export function findModuleByRoute(path: string): AppModule | undefined {
  return modules.find((m) => path === m.route || path.startsWith(`${m.route}/`))
}
