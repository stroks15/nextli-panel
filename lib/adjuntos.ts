// Validación de adjuntos de auto-bots según límites de WhatsApp Cloud API.

export interface LimiteAdjunto {
  tipo: "document" | "video" | "image" | "audio";
  etiqueta: string;
  maxBytes: number;
  mimes: string[];
  extensiones: string[];
}

export const LIMITES_ADJUNTOS: LimiteAdjunto[] = [
  {
    tipo: "image",
    etiqueta: "Imagen (JPG, PNG, WEBP) · hasta 5 MB",
    maxBytes: 5 * 1024 * 1024,
    mimes: ["image/jpeg", "image/png", "image/webp"],
    extensiones: [".jpg", ".jpeg", ".png", ".webp"],
  },
  {
    tipo: "audio",
    etiqueta: "Audio (OGG, MP3, M4A) · hasta 16 MB",
    maxBytes: 16 * 1024 * 1024,
    mimes: ["audio/ogg", "audio/mpeg", "audio/mp4", "audio/x-m4a"],
    extensiones: [".ogg", ".mp3", ".m4a"],
  },
  {
    tipo: "video",
    etiqueta: "Video (MP4, 3GP) · hasta 16 MB",
    maxBytes: 16 * 1024 * 1024,
    mimes: ["video/mp4", "video/3gpp"],
    extensiones: [".mp4", ".3gp"],
  },
  {
    tipo: "document",
    etiqueta: "Documento PDF · hasta 100 MB",
    maxBytes: 100 * 1024 * 1024,
    mimes: ["application/pdf"],
    extensiones: [".pdf"],
  },
];

export function clasificarAdjunto(
  nombre: string,
  mime: string
): LimiteAdjunto | null {
  const ext = "." + (nombre.split(".").pop() || "").toLowerCase();
  return (
    LIMITES_ADJUNTOS.find((l) => l.mimes.includes(mime) || l.extensiones.includes(ext)) ||
    null
  );
}

export function validarAdjunto(
  nombre: string,
  mime: string,
  tamano: number
): { ok: true; limite: LimiteAdjunto } | { ok: false; error: string } {
  const limite = clasificarAdjunto(nombre, mime);
  if (!limite) {
    return {
      ok: false,
      error:
        "Tipo de archivo no compatible con WhatsApp. Usa PDF, video MP4/3GP, imagen JPG/PNG/WEBP o audio OGG/MP3/M4A.",
    };
  }
  if (tamano > limite.maxBytes) {
    const mb = (limite.maxBytes / (1024 * 1024)).toFixed(0);
    return { ok: false, error: `El archivo supera el límite de ${mb} MB para este tipo en WhatsApp.` };
  }
  return { ok: true, limite };
}

export function formatoTamano(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
