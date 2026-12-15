import { extraerCodigoNXT } from "./codigo-nxt";
import type { Pedido } from "./types";

// Lectura de la nota de remisión en PDF, 100% en el navegador con pdfjs-dist.
//
// Importante: el PDF que genera el configurador es una imagen JPEG dentro de
// un PDF de una página, así que normalmente NO trae texto extraíble. En ese
// caso se extrae el código NXT del nombre del archivo
// (Nota-Remision-NXT-XXXX-XXXX-Mascota-Tutor.pdf) y el resto se captura
// manualmente en el formulario prellenado. Si el PDF sí trae texto (por
// ejemplo, una versión futura), se detectan los campos automáticamente.

export interface ResultadoLecturaPdf {
  campos: Partial<Pedido>;
  textoExtraido: string;
  aviso: string;
}

const VERSION_PDFJS = "4.10.38";

export async function leerNotaRemisionPdf(archivo: File): Promise<ResultadoLecturaPdf> {
  const campos: Partial<Pedido> = { origen: "pdf" };
  const codigoArchivo = extraerCodigoNXT(archivo.name);
  if (codigoArchivo) campos.codigo = codigoArchivo;

  // Nombre típico: Nota-Remision-NXT-7K3P-9Q2M-Kira-Maria-Lopez.pdf
  const partesNombre = archivo.name.replace(/\.pdf$/i, "").split("-");
  const idxCodigo = partesNombre.findIndex((p) => p.toUpperCase() === "NXT");
  if (idxCodigo >= 0 && partesNombre.length > idxCodigo + 3) {
    campos.mascota = partesNombre[idxCodigo + 3].replace(/_/g, " ");
    const tutor = partesNombre.slice(idxCodigo + 4).join(" ").replace(/_/g, " ").trim();
    if (tutor) campos.tutor = tutor;
  }

  let texto = "";
  try {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${VERSION_PDFJS}/build/pdf.worker.min.mjs`;
    const datos = new Uint8Array(await archivo.arrayBuffer());
    const doc = await pdfjs.getDocument({ data: datos }).promise;
    for (let i = 1; i <= doc.numPages; i++) {
      const pagina = await doc.getPage(i);
      const contenido = await pagina.getTextContent();
      texto += contenido.items.map((it) => ("str" in it ? it.str : "")).join(" ") + "\n";
    }
  } catch {
    texto = "";
  }

  if (texto.trim().length > 20) {
    const codigoTexto = extraerCodigoNXT(texto);
    if (codigoTexto) campos.codigo = codigoTexto;
    const buscar = (re: RegExp) => texto.match(re)?.[1]?.trim() || "";
    campos.tutor = campos.tutor || buscar(/Nombre completo\s+(.+?)\s+Tel/i);
    campos.telefono = buscar(/Tel[eé]fono[^0-9]*([0-9 +]{10,})/i).replace(/\s+/g, "");
    campos.mascota = campos.mascota || buscar(/Nombre de la mascota\s+(.+?)\s+Especie/i);
    if (/comunitaria/i.test(texto)) campos.servicio = "Cremación comunitaria";
    else if (/individual/i.test(texto)) campos.servicio = "Cremación individual";
    if (/Paquete Plus/i.test(texto)) campos.paquetePlus = true;
    const total = texto.match(/TOTAL A PAGAR\s*\$?([\d.,]+)/i);
    if (total) campos.total = Number(total[1].replace(/,/g, "")) || null;
    return {
      campos,
      textoExtraido: texto,
      aviso:
        "Se detectó texto en el PDF y se prellenaron los campos encontrados. Revisa y completa lo que falte antes de guardar.",
    };
  }

  return {
    campos,
    textoExtraido: "",
    aviso:
      "Este PDF es una imagen (así lo genera el configurador), por lo que no trae texto extraíble. " +
      (campos.codigo
        ? `Se prellenó el código ${campos.codigo} desde el nombre del archivo`
        : "No se encontró el código NXT en el nombre del archivo") +
      (campos.mascota ? ` y el nombre de la mascota (${campos.mascota})` : "") +
      ". Captura el resto de los datos en el formulario; puedes ver la nota en otra pestaña para copiarlos.",
  };
}
