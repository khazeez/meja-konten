"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sambungkan, simpanAplikasi, type PilihanHalaman } from "@/lib/akun";
import { pilihBrand } from "@/lib/aktif";
import { kaitkanSesi, keluar, masuk, ownerKini, ubahPassword, wajibMasuk } from "@/lib/auth";
import { ambilBrand, buatBrand, hapusBrand, simpanBrand } from "@/lib/brand";
import { jelaskanGalatDb, q } from "@/lib/db";
import { Galat } from "@/lib/galat";
import { kirimBalasan, siapkanBalasan } from "@/lib/inbox";
import * as K from "@/lib/konten";
import { hapusIde, pakaiIde, simpanIde } from "@/lib/ide";
import { hapusMedia } from "@/lib/media";
import { hapusBot, hubungkanChat, putuskanChat, simpanBot } from "@/lib/telegram";
import { hapusPostingan } from "@/lib/terbit";
import { aturIzinKlien, cabutKlien } from "@/lib/oauth";
import { pelakuKini, sebagai, simpanOwner } from "@/lib/owner";
import { PLATFORM, type Platform } from "@/lib/platform";
import { dariWib } from "@/lib/waktu";

export type Hasil = { galat?: string; ok?: string; halaman?: PilihanHalaman };
const teks = (f: FormData, k: string) => String(f.get(k) ?? "");
const platform = (f: FormData): Platform => {
  const p = PLATFORM.find((x) => x === f.get("platform"));
  if (!p) throw new Galat("Platform tidak dikenal.");
  return p;
};
/** Brand ditentukan oleh halaman yang mengirim, bukan pilihan terbaru, karena tab lain bisa sudah berganti brand. */
const brand = (f: FormData) => Number(f.get("brand"));
const jadwal = (f: FormData) => {
  const d = dariWib(teks(f, "jadwal"));
  if (!d) throw new Galat("Pilih tanggal dan jam.");
  return d;
};

/** Setiap aksi pribadi: wajib login, kesalahan yang dikenal menjadi pesan. */
async function jalankan(fn: () => Promise<Hasil | void>): Promise<Hasil> {
  await wajibMasuk();
  try {
    const h = await sebagai((await ownerKini())?.nama, fn);
    revalidatePath("/", "layout");
    return h ?? {};
  } catch (e) {
    if (e instanceof Galat) return { galat: e.message };
    throw e;
  }
}

export async function aksiMasuk(_: Hasil, f: FormData): Promise<Hasil> {
  try {
    await masuk(teks(f, "username"), teks(f, "password"));
  } catch (e) {
    if (e instanceof Galat) return { galat: e.message };
    const sebab = jelaskanGalatDb(e);
    if (sebab) return { galat: sebab };
    throw e;
  }
  const l = teks(f, "lanjut");
  redirect(/^\/(?![/\\])/.test(l) ? l : "/");
}
export async function aksiKeluar() {
  await keluar();
  redirect("/masuk");
}

export async function aksiKontenBaru(_: Hasil, f: FormData): Promise<Hasil> {
  let id = "";
  const h = await jalankan(async () => {
    // Dari kalender: tanggalnya jadi usulan, jam 09.00 atau 19.00 bila pagi sudah lewat.
    const usulan = ["09:00", "19:00"].map((j) => dariWib(`${teks(f, "tanggal")}T${j}`)).find((d) => d && d.getTime() > Date.now()) ?? null;
    id = await K.buatKonten(
      { brand_id: brand(f), topik: teks(f, "topik"), tujuan: teks(f, "tujuan"), catatan: teks(f, "catatan"), sumber: "manual" },
      PLATFORM.filter((p) => f.getAll("platform").includes(p)).map((p) => ({ platform: p, teks: "", usulan_jadwal: usulan })));
    if (teks(f, "ide")) await pakaiIde(brand(f), teks(f, "ide"), id);
  });
  if (h.galat) return h;
  redirect(`/konten/${id}`);
}

export async function aksiSimpanDraf(_: Hasil, f: FormData): Promise<Hasil> {
  return jalankan(async () => {
    const mau = teks(f, "aksi");
    // Browser mengirim baris baru sebagai CRLF; hitungan karakter memakai LF.
    const isi = { teks: teks(f, "teks").replace(/\r\n/g, "\n"), media: f.getAll("media").map(String) };
    const aksi: K.Aksi =
      mau === "setujui" ? { jenis: "setujui", jadwal: null }
      : mau === "jadwalkan" ? { jenis: "setujui", jadwal: jadwal(f), ikut: teks(f, "ikut").split(",").filter(Boolean).map((s) => ({ id: s.split(":")[0], versi: Number(s.split(":")[1]) })) }
      : mau === "sekarang" ? { jenis: "setujui", jadwal: new Date() }
      : { jenis: mau === "bagikan-media" ? "bagikan-media" : "simpan" };
    if (await K.simpanDraf(teks(f, "id"), Number(f.get("versi")), isi, aksi)) return { ok: "Tersimpan. Isinya berubah, jadi perlu disetujui lagi." };
    return { ok: { setujui: "Disetujui.", jadwalkan: f.get("ikut") ? "Semua dijadwalkan." : "Dijadwalkan.", "bagikan-media": "Foto dipakai di semua versi.", sekarang: "Masuk antrean, terbit dalam beberapa saat." }[mau] ?? "Tersimpan." };
  });
}

/** Memutuskan satu atau beberapa draf. Tiap draf diperiksa sendiri; yang tidak bisa dilewati dan disebutkan alasannya. */
export async function aksiPersetujuan(_: Hasil, f: FormData): Promise<Hasil> {
  return jalankan(async () => {
    const pilih = f.getAll("draf").map(String).slice(0, 200).map((s) => { const [id, versi] = s.split(":"); return { id, versi: Number(versi) }; });
    if (!pilih.length) throw new Galat("Belum ada draf yang dipilih.");
    const b = brand(f);
    const putusan = {
      setujui: { kata: "disetujui", fn: async (id: string, v: number) => {
        const mau = teks(f, `jadwal-${id}`);
        const waktu = mau ? dariWib(mau) : null;
        if (mau && !waktu) throw new Galat("Jadwalnya tidak terbaca. Pilih ulang.");
        await K.setujuiDraf(b, id, v, waktu);
      } },
      sekarang: { kata: "masuk antrean, terbit dalam beberapa saat", fn: (id: string, v: number) => K.setujuiDraf(b, id, v, new Date()) },
      revisi: { kata: "dikirim untuk direvisi", fn: (id: string, v: number) => K.mintaRevisi(b, id, v, teks(f, "catatan")) },
      tolak: { kata: "ditolak", fn: (id: string, v: number) => K.tolakDraf(b, id, v) },
      pulihkan: { kata: "dipulihkan", fn: (id: string, v: number) => K.pulihkanDraf(b, id, v) },
    };
    const mau = teks(f, "aksi");
    if (!Object.hasOwn(putusan, mau)) throw new Galat("Pilihan tidak dikenal.");
    const { kata, fn } = putusan[mau as keyof typeof putusan];
    const gagal: string[] = [];
    for (const { id, versi } of pilih) {
      try { await fn(id, versi); } catch (e) {
        if (!(e instanceof Galat)) throw e;
        const d = await K.sebutanDraf(id);
        gagal.push(d ? `${d}: ${e.message}` : e.message);
      }
    }
    const n = pilih.length - gagal.length;
    return { ...(n && { ok: `${n} draf ${kata}.` }), ...(gagal.length && { galat: `${pilih.length > 1 ? `${gagal.length} dilewati. ` : ""}${gagal.join(" ")}` }) };
  });
}

export async function aksiDraf(_: Hasil, f: FormData): Promise<Hasil> {
  let kosong = false;
  const h = await jalankan(async () => {
    const id = teks(f, "id");
    const dicek = f.get("dicek") === "ya";
    switch (teks(f, "aksi")) {
      case "pindah": await K.pindahJadwal(id, jadwal(f)); return { ok: "Jadwal dipindahkan." };
      case "ke-draf": await K.kembalikanKeDraf(id, dicek); return;
      case "coba-lagi": await K.cobaLagi(id, dicek); return;
      case "hapus-postingan": {
        const { platform: p } = await hapusPostingan(await K.brandDraf(id), id, true, pelakuKini());
        return { ok: `Postingan dihapus dari ${p}.` };
      }
      case "tandai-terbit": await K.tandaiTerbit(id); return;
      case "hapus": {
        await K.hapusDraf(id);
        kosong = !!f.get("konten") && !(await K.ambilKonten(teks(f, "konten")));
        return;
      }
    }
  });
  if (kosong) redirect("/konten");
  return h;
}

export async function aksiHapusKonten(_: Hasil, f: FormData): Promise<Hasil> {
  const h = await jalankan(async () => {
    await K.hapusKonten(teks(f, "id"));
    return { ok: "Konten dihapus." };
  });
  if (h.ok && f.get("pulang")) redirect("/konten");
  return h;
}

export const aksiHapusMedia = async (_: Hasil, f: FormData) => jalankan(async () => {
  if (!K.uuidSah(f.get("id"))) throw new Galat("Media tidak ditemukan.");
  await hapusMedia(teks(f, "id"));
});

export const aksiOwner = async (_: Hasil, f: FormData) => jalankan(async () => {
  const kini = await ownerKini();
  const id = await simpanOwner(kini?.id ?? null, { nama: teks(f, "nama"), username: teks(f, "username") });
  if (!kini) await kaitkanSesi(id);
  return { ok: "Profil tersimpan." };
});

export const aksiPassword = async (_: Hasil, f: FormData) => jalankan(async () => {
  await ubahPassword(teks(f, "password_lama"), teks(f, "password_baru"));
  return { ok: "Password diganti." };
});

export const aksiIde = async (_: Hasil, f: FormData) => jalankan(async () => {
  await simpanIde(brand(f), { judul: teks(f, "judul"), sudut: teks(f, "sudut"), sumber: teks(f, "sumber") }, pelakuKini());
  return { ok: "Ide tersimpan." };
});
export const aksiHapusIde = async (_: Hasil, f: FormData) => jalankan(async () => { await hapusIde(brand(f), teks(f, "id")); return { ok: "Ide dihapus." }; });

export const aksiTelegram = async (_: Hasil, f: FormData) => jalankan(async () => {
  const mau = teks(f, "aksi");
  if (mau === "bot") { await simpanBot(teks(f, "token")); return { ok: "Bot tersimpan." }; }
  if (mau === "hapus-bot") { await hapusBot(); return { ok: "Bot dihapus." }; }
  const o = await ownerKini();
  if (!o) throw new Galat("Keluar dulu, lalu masuk lagi dengan username kamu.");
  if (mau === "putus") { await putuskanChat(o.id); return { ok: "Pengingat dimatikan." }; }
  await hubungkanChat(o.id);
  return { ok: "Telegram tersambung." };
});

export const aksiBrand = async (_: Hasil, f: FormData) => jalankan(async () => {
  await simpanBrand(brand(f), {
    nama: teks(f, "nama").trim(), gaya_bahasa: teks(f, "gaya_bahasa").trim(), audiens: teks(f, "audiens").trim(),
    catatan: teks(f, "catatan").trim(),
    kata_terlarang: teks(f, "kata_terlarang").split(/[,\n]/).map((s) => s.trim()).filter(Boolean),
    contoh_caption: f.getAll("contoh").map((s) => String(s).replace(/\r\n/g, "\n").trim()).filter(Boolean),
  });
  return { ok: "Profil brand tersimpan." };
});

export async function aksiPilihBrand(id: number) {
  await jalankan(async () => { await pilihBrand((await ambilBrand(id)).id); });
}
export async function aksiBrandBaru(_: Hasil, f: FormData): Promise<Hasil> {
  const h = await jalankan(async () => { await pilihBrand(await buatBrand(teks(f, "nama"))); });
  if (h.galat) return h;
  redirect("/pengaturan");
}
export async function aksiHapusBrand(_: Hasil, f: FormData): Promise<Hasil> {
  const h = await jalankan(() => hapusBrand(brand(f)));
  if (h.galat) return h;
  redirect("/");
}

export const aksiAplikasi = async (_: Hasil, f: FormData) => jalankan(async () => {
  const { nama } = await simpanAplikasi(teks(f, "app_id"), teks(f, "app_secret"));
  return { ok: `Aplikasi ${nama} tersimpan.` };
});
export const aksiHapusAplikasi = async () => jalankan(async () => { await q("delete from aplikasi_meta"); });

export const aksiSambung = async (_: Hasil, f: FormData) => jalankan(async () => {
  const halaman = await sambungkan(brand(f), platform(f), teks(f, "token"), teks(f, "halaman") || undefined);
  return halaman ? { halaman } : { ok: "Akun tersambung." };
});
export const aksiPutus = async (_: Hasil, f: FormData) => jalankan(async () => {
  await q("delete from akun where brand_id = $1 and platform = $2", [brand(f), platform(f)]);
});
export const aksiIzin = async (_: Hasil, f: FormData) => jalankan(async () => {
  const boleh = teks(f, "aksi") === "nyala";
  await aturIzinKlien(teks(f, "id"), boleh);
  return { ok: boleh ? "AI sekarang boleh mengatur jadwal, posting, dan menghapus." : "Izin AI dibatalkan." };
});
export const aksiCabut = async (_: Hasil, f: FormData) => jalankan(async () => { await cabutKlien(teks(f, "id")); });

export const aksiBalas = async (_: Hasil, f: FormData) => jalankan(async () => {
  if (teks(f, "aksi") === "simpan") {
    await siapkanBalasan(teks(f, "id"), teks(f, "teks"));
    return { ok: "Rancangan disimpan." };
  }
  await kirimBalasan(teks(f, "id"), teks(f, "teks"));
  return { ok: "Balasan terkirim." };
});
