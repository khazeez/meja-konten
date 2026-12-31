import { env } from "../env";
import type { Platform } from "../platform";
import { meta, MetaGalat } from "./http";

export type Kredensial = { id: string; token: string };
export type Kiriman = { teks: string; media: { url: string; jenis: "gambar" | "video" }[] };
export type StatusContainer = { status: "siap" | "proses" | "galat" | "kedaluwarsa" | "terbit"; sebab?: string };

/** Instagram dan Threads: buat container, tunggu siap, lalu terbitkan. */
export interface PenerbitContainer {
  buat(k: Kredensial, isi: Kiriman): Promise<string>;
  status(k: Kredensial, container: string): Promise<StatusContainer>;
  /** Menggabungkan anak carousel yang sudah siap. */
  gabung(k: Kredensial, anak: string[], teks: string): Promise<string>;
  terbitkan(k: Kredensial, container: string): Promise<string>;
}

/** Anak carousel disimpan sebagai "anak:1,2,3" sampai induknya dibuat. */
export const AWALAN_ANAK = "anak:";

const petaStatus = (s?: string, sebab?: string): StatusContainer => {
  switch (s) {
    case "FINISHED": return { status: "siap" };
    case "PUBLISHED": return { status: "terbit" };
    case "EXPIRED": return { status: "kedaluwarsa" };
    case "ERROR": return { status: "galat", sebab };
    default: return { status: "proses" };
  }
};

async function buatAnak(url: string, k: Kredensial, isi: Kiriman, jenisGambar?: string) {
  const id: string[] = [];
  for (const m of isi.media) {
    const r = await meta("POST", url, k.token, {
      is_carousel_item: true,
      ...(m.jenis === "video" ? { media_type: "VIDEO", video_url: m.url } : { media_type: jenisGambar, image_url: m.url }),
    });
    id.push(r.id);
  }
  return AWALAN_ANAK + id.join(",");
}

const instagram: PenerbitContainer = {
  async buat(k, isi) {
    const url = `${env.igBase}/${k.id}/media`;
    if (isi.media.length > 1) return buatAnak(url, k, isi);
    const [m] = isi.media;
    return (await meta("POST", url, k.token, {
      caption: isi.teks,
      ...(m.jenis === "video" ? { media_type: "REELS", video_url: m.url } : { image_url: m.url }),
    })).id;
  },
  async status(k, c) {
    const r = await meta<{ status_code?: string; status?: string }>(
      "GET", `${env.igBase}/${c}`, k.token, { fields: "status_code,status" });
    return petaStatus(r.status_code, r.status);
  },
  async gabung(k, anak, teks) {
    return (await meta("POST", `${env.igBase}/${k.id}/media`, k.token, {
      media_type: "CAROUSEL", children: anak.join(","), caption: teks,
    })).id;
  },
  async terbitkan(k, c) {
    return (await meta("POST", `${env.igBase}/${k.id}/media_publish`, k.token, { creation_id: c })).id;
  },
};

const threads: PenerbitContainer = {
  async buat(k, isi) {
    const url = `${env.threadsBase}/${k.id}/threads`;
    if (isi.media.length > 1) return buatAnak(url, k, isi, "IMAGE");
    const m = isi.media[0];
    return (await meta("POST", url, k.token, {
      text: isi.teks || undefined,
      ...(!m ? { media_type: "TEXT" }
        : m.jenis === "video" ? { media_type: "VIDEO", video_url: m.url }
        : { media_type: "IMAGE", image_url: m.url }),
    })).id;
  },
  async status(k, c) {
    const r = await meta<{ status?: string; error_message?: string }>(
      "GET", `${env.threadsBase}/${c}`, k.token, { fields: "status,error_message" });
    return petaStatus(r.status, r.error_message);
  },
  async gabung(k, anak, teks) {
    return (await meta("POST", `${env.threadsBase}/${k.id}/threads`, k.token, {
      media_type: "CAROUSEL", children: anak.join(","), text: teks || undefined,
    })).id;
  },
  async terbitkan(k, c) {
    return (await meta("POST", `${env.threadsBase}/${k.id}/threads_publish`, k.token, { creation_id: c })).id;
  },
};

export const penerbitContainer = { instagram, threads };

const rapi = (s: string) => s.replace(/\s+/g, " ").trim();

export const facebook = {
  /** Foto album diunggah tersembunyi dulu; aman diulang karena belum terlihat siapa pun. */
  async siapkan(k: Kredensial, isi: Kiriman): Promise<string[]> {
    if (isi.media.length < 2) return [];
    const id: string[] = [];
    for (const m of isi.media) {
      id.push((await meta("POST", `${env.fbBase}/${k.id}/photos`, k.token, { url: m.url, published: false })).id);
    }
    return id;
  },
  async terbitkan(k: Kredensial, isi: Kiriman, foto: string[]): Promise<string> {
    const m = isi.media[0];
    if (m?.jenis === "video") {
      return (await meta("POST", `${env.fbBase}/${k.id}/videos`, k.token, { file_url: m.url, description: isi.teks })).id;
    }
    if (m && foto.length === 0) {
      const r = await meta<{ id: string; post_id?: string }>("POST", `${env.fbBase}/${k.id}/photos`, k.token, {
        url: m.url, caption: isi.teks,
      });
      return r.post_id ?? r.id;
    }
    const lampiran = Object.fromEntries(foto.map((id, i) => [`attached_media[${i}]`, JSON.stringify({ media_fbid: id })]));
    return (await meta("POST", `${env.fbBase}/${k.id}/feed`, k.token, { message: isi.teks, ...lampiran })).id;
  },
  /** Mencari postingan yang mungkin sudah terbit saat jawaban Meta terputus. */
  async cari(k: Kredensial, teks: string, sejak: Date): Promise<string | null> {
    const r = await meta<{ data: { id: string; message?: string; created_time: string }[] }>(
      "GET", `${env.fbBase}/${k.id}/feed`, k.token, {
        fields: "id,message,created_time", limit: 50, since: Math.floor(sejak.getTime() / 1000) - 60,
      });
    return r.data.find((p) => rapi(p.message ?? "") === rapi(teks))?.id ?? null;
  },
};

/** Instagram hanya menyediakan hapus untuk Facebook Login, sedangkan aplikasi ini memakai Instagram Login. */
export const BISA_HAPUS: Record<Platform, boolean> = { instagram: false, facebook: true, threads: true };
export async function hapusDiPlatform(platform: Platform, k: Kredensial, id: string) {
  const r = await meta<{ success?: boolean }>("DELETE", `${platform === "facebook" ? env.fbBase : env.threadsBase}/${id}`, k.token);
  if (r.success !== true) throw new MetaGalat("Meta tidak memastikan postingannya terhapus.", false, false);
}

/** Tautan hanya pelengkap: kegagalannya tidak mengubah status terbit. */
export async function ambilPermalink(platform: Platform, k: Kredensial, id: string): Promise<string | null> {
  const base = { instagram: env.igBase, facebook: env.fbBase, threads: env.threadsBase }[platform];
  const kolom = platform === "facebook" ? "permalink_url" : "permalink";
  try {
    const r = await meta<Record<string, string>>("GET", `${base}/${id}`, k.token, { fields: kolom });
    const v = r[kolom];
    if (!v) return null;
    return v.startsWith("/") ? `https://www.facebook.com${v}` : v;
  } catch {
    return null;
  }
}
