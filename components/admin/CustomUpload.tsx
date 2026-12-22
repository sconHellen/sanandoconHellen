"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { confirmCustomDelivery, prepareCustomUpload } from "@/app/admin/actions";
import buttons from "@/components/Button.module.css";
import styles from "@/app/admin/(panel)/panel.module.css";

/**
 * Hellen uploads the finished meditation straight to storage, then confirms the delivery: her
 * package (.zip with the scene, voice and music, shown with the space player) or only the audio.
 */
export function CustomUpload({ id, replacing }: { id: string; replacing: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [unpacking, setUnpacking] = useState(false);

  const put = (url: string, file: File, contentType: string) =>
    new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", url);
      xhr.setRequestHeader("Content-Type", contentType);
      xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
      xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`HTTP ${xhr.status}`)));
      xhr.onerror = () => reject(new Error("network"));
      xhr.send(file);
    });

  /** Whether an MP4 has images (the browser reads its metadata); unsure → treated as video. */
  const hasVideo = (file: File) =>
    new Promise<boolean>((resolve) => {
      if (!/\.mp4$/i.test(file.name)) return resolve(false);
      const url = URL.createObjectURL(file);
      const v = document.createElement("video");
      const done = (r: boolean) => {
        clearTimeout(timer);
        URL.revokeObjectURL(url);
        resolve(r);
      };
      const timer = setTimeout(() => done(true), 8000);
      v.preload = "metadata";
      v.muted = true;
      v.onloadedmetadata = () => done(v.videoWidth > 0);
      v.onerror = () => done(true);
      v.src = url;
    });

  const go = async () => {
    const file = input.current?.files?.[0];
    if (!file) return setMessage("Elige primero el paquete .zip o el audio.");
    setMessage(null);
    setProgress(0);
    const ticket = await prepareCustomUpload(id, file.name, file.size, await hasVideo(file));
    if (!ticket.ok) {
      setProgress(null);
      return setMessage(ticket.error);
    }
    try {
      await put(ticket.url, file, ticket.contentType);
    } catch {
      setProgress(null);
      return setMessage("No se pudo subir el archivo. Revisa tu conexión e inténtalo de nuevo.");
    }
    setUnpacking(/\.zip$/i.test(file.name));
    const done = await confirmCustomDelivery(id, ticket.key);
    setUnpacking(false);
    setProgress(null);
    if (!done.ok) return setMessage(done.error ?? "No se pudo confirmar la entrega.");
    setMessage(replacing ? "Listo: la meditación se reemplazó." : "¡Entregada! Le enviamos un correo a la persona.");
    router.refresh();
  };

  return (
    <div className={styles.card}>
      <div className={styles.field}>
        <label htmlFor="audio">{replacing ? "Reemplazar la meditación (no se vuelve a enviar el correo)" : "Paquete de la meditación (.zip), el video (MP4) o solo el audio"}</label>
        <input id="audio" ref={input} type="file" accept=".zip,.mp3,.m4a,.mp4,.wav,application/zip,audio/*,video/mp4" aria-describedby="audio-ayuda" />
        <span id="audio-ayuda" className={styles.muted}>
          El .zip es el mismo paquete de las meditaciones del catálogo (index.html, voz y música): la persona la ve con su escena. Con solo el audio
          (MP3, M4A o WAV) la escucha con un reproductor sencillo. Un MP4 con imagen (por ejemplo, la animación de la meditación) lo ve como
          video, sin botón de descarga.
        </span>
      </div>
      <p>
        <button type="button" className={buttons.primary} onClick={go} disabled={progress !== null}>
          {unpacking ? "Preparando la escena…" : progress !== null ? `Subiendo… ${progress} %` : replacing ? "Subir y reemplazar" : "Subir y entregar"}
        </button>
      </p>
      {message ? (
        <p role="status" className={styles.muted}>
          {message}
        </p>
      ) : null}
    </div>
  );
}
