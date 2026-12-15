"use client";

import { useMemo, useRef, useState } from "react";
import { FileText, Pause, Play, Plus, Trash2, Undo2 } from "lucide-react";
import { esCodigoNXTValido, normalizarCodigoNXT } from "@/lib/codigo-nxt";
import { siguientePaso } from "@/lib/flujo";
import { leerNotaRemisionPdf } from "@/lib/pdf-nota";
import type { Panel } from "@/lib/store";
import type { EstadoPedido, Pedido } from "@/lib/types";
import { ESTADOS } from "@/lib/types";
import {
  Aviso,
  Campo,
  DialogoConfirmacion,
  InsigniaEstado,
  ModalFormulario,
  claseInput,
  formatoDinero,
  formatoFechaHora,
  useAvisoTemporal,
} from "./ui";

const ESPECIES = ["Perro", "Gato", "Ave", "Pez", "Otros animales"];
const PESOS = ["0 – 10 kg", "11 – 25 kg", "26 – 45 kg", "Más de 45 kg"];
const SERVICIOS = ["Cremación individual", "Cremación comunitaria", "Eutanasia asistida"];
const PAGOS = ["No pagado", "Pago liquidado", "Pago del 50%", "Otro"];
const VINILOS = ["", "Plateado", "Blanco", "Negro", "Dorado"];

function TarjetaPedido({
  pedido,
  panel,
  onAviso,
}: {
  pedido: Pedido;
  panel: Panel;
  onAviso: (t: string, tipo?: "ok" | "error" | "info") => void;
}) {
  const [confirmarDeshacer, setConfirmarDeshacer] = useState(false);
  const [confirmarAvance, setConfirmarAvance] = useState(false);
  const [confirmarDescartar, setConfirmarDescartar] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const paso = siguientePaso(pedido);

  const avanzar = async () => {
    setConfirmarAvance(false);
    setProcesando(true);
    try {
      const resultado = await panel.avanzarPedido(pedido.id);
      if (resultado.aviso) onAviso(resultado.aviso, resultado.tipo);
    } catch (e) {
      onAviso(
        `No se pudo actualizar el pedido: ${e instanceof Error ? e.message : "error desconocido"}`,
        "error"
      );
    } finally {
      setProcesando(false);
    }
  };

  const alternarPausa = async () => {
    try {
      await panel.pausarChat(pedido.id, !pedido.botPausado);
      onAviso(
        pedido.botPausado
          ? `Bot reactivado en el chat de ${pedido.codigo}; se limpió «Requiere acompañamiento humano».`
          : `Bot pausado en el chat de ${pedido.codigo}: no responderá hasta reactivarlo.`,
        "info"
      );
    } catch (e) {
      onAviso(`No se pudo cambiar la pausa: ${e instanceof Error ? e.message : "error"}`, "error");
    }
  };

  return (
    <article className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-mono text-base font-bold tracking-wide">{pedido.codigo}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Creado el {formatoFechaHora(pedido.creadoEn)} · Actualizado {formatoFechaHora(pedido.actualizadoEn)}
          </p>
        </div>
        <InsigniaEstado estado={pedido.estado} />
      </div>

      {pedido.requiereHumano && (
        <p className="mt-3 rounded-2xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800 dark:bg-rose-950 dark:text-rose-200">
          Requiere acompañamiento humano: el bot está en silencio en este chat.
        </p>
      )}

      <div className="mt-3 space-y-1 text-sm leading-relaxed">
        <p>
          <strong>{pedido.mascota}</strong> · {pedido.especie}
          {pedido.raza ? ` / ${pedido.raza}` : ""}
          {pedido.color ? ` · ${pedido.color}` : ""} · {pedido.peso}
        </p>
        <p>
          Tutor: {pedido.tutor} ·{" "}
          <a className="font-semibold text-emerald-700 underline dark:text-emerald-300" href={`tel:${pedido.telefono}`}>
            {pedido.telefono}
          </a>
        </p>
        {pedido.direccion && <p className="text-slate-600 dark:text-slate-300">{pedido.direccion}</p>}
        <p className="text-slate-600 dark:text-slate-300">
          {pedido.servicio}
          {pedido.urna ? ` · ${pedido.urna}` : ""}
          {pedido.colorVinilo ? ` · Vinilo ${pedido.colorVinilo}` : ""}
          {pedido.paquetePlus ? " · Paquete Plus" : ""}
          {pedido.certificado ? ` · Certificado: ${pedido.certificado}` : ""}
        </p>
        <p className="text-slate-600 dark:text-slate-300">
          Pago: {pedido.estadoPago} · Total: {formatoDinero(pedido.total)}
        </p>
        {pedido.dedicatoria && (
          <p className="italic text-slate-500 dark:text-slate-400">“{pedido.dedicatoria}”</p>
        )}
        {pedido.notas && <p className="text-slate-500 dark:text-slate-400">Nota: {pedido.notas}</p>}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {paso && (
          <button
            onClick={() => setConfirmarAvance(true)}
            disabled={procesando}
            className="min-h-14 flex-1 rounded-2xl bg-emerald-500 px-5 py-3 text-base font-bold text-white shadow-sm active:bg-emerald-600 disabled:opacity-60"
          >
            {procesando ? "Procesando…" : paso.boton}
          </button>
        )}
        <button
          onClick={() => void alternarPausa()}
          className="flex min-h-14 items-center gap-1 rounded-2xl border border-slate-300 px-4 py-3 text-sm font-semibold dark:border-slate-600"
          title="Pausar o reactivar el bot en este chat"
        >
          {pedido.botPausado ? (
            <>
              <Play className="h-4 w-4" aria-hidden /> Reactivar bot
            </>
          ) : (
            <>
              <Pause className="h-4 w-4" aria-hidden /> Pausar bot
            </>
          )}
        </button>
        {pedido.estado !== "por_confirmar" && (
          <button
            onClick={() => setConfirmarDeshacer(true)}
            className="flex min-h-14 items-center gap-1 rounded-2xl border border-slate-300 px-4 py-3 text-sm font-semibold dark:border-slate-600"
          >
            <Undo2 className="h-4 w-4" aria-hidden /> Deshacer último cambio
          </button>
        )}
        {pedido.estado === "por_confirmar" && (
          <button
            onClick={() => setConfirmarDescartar(true)}
            className="flex min-h-14 items-center gap-1 rounded-2xl border border-red-300 px-4 py-3 text-sm font-semibold text-red-600 dark:border-red-800"
          >
            <Trash2 className="h-4 w-4" aria-hidden /> Descartar
          </button>
        )}
      </div>

      <DialogoConfirmacion
        abierto={confirmarAvance}
        titulo={paso?.boton || "Confirmar paso"}
        mensaje={
          pedido.botPausado
            ? `El pedido ${pedido.codigo} avanzará de estado, pero el bot está pausado en este chat y no se enviará el mensaje por WhatsApp.`
            : panel.modoReal
              ? `El pedido ${pedido.codigo} avanzará de estado y se enviará el mensaje de esta etapa por WhatsApp a ${pedido.tutor || "el tutor"}.`
              : `El pedido ${pedido.codigo} avanzará de estado. Modo demostración: el mensaje quedará registrado, no se envía nada real.`
        }
        textoConfirmar={paso?.boton || "Sí, continuar"}
        onCancelar={() => setConfirmarAvance(false)}
        onConfirmar={() => void avanzar()}
      />
      <DialogoConfirmacion
        abierto={confirmarDescartar}
        titulo="Descartar registro"
        mensaje={`Se eliminará el registro ${pedido.codigo} de la bandeja «Por confirmar» (${pedido.mascota}). Úsalo para consultas atendidas o pedidos que no se confirmaron. Esta acción no se puede deshacer.`}
        textoConfirmar="Sí, descartar"
        peligro
        onCancelar={() => setConfirmarDescartar(false)}
        onConfirmar={async () => {
          setConfirmarDescartar(false);
          try {
            await panel.descartarPedido(pedido.id);
            onAviso(`Registro ${pedido.codigo} descartado de «Por confirmar».`, "info");
          } catch (e) {
            onAviso(`No se pudo descartar: ${e instanceof Error ? e.message : "error"}`, "error");
          }
        }}
      />
      <DialogoConfirmacion
        abierto={confirmarDeshacer}
        titulo="Deshacer último cambio"
        mensaje={`El pedido ${pedido.codigo} volverá al estado anterior. No se enviará ningún mensaje de WhatsApp por este ajuste.`}
        textoConfirmar="Sí, deshacer"
        onCancelar={() => setConfirmarDeshacer(false)}
        onConfirmar={async () => {
          setConfirmarDeshacer(false);
          try {
            await panel.deshacerPedido(pedido.id);
            onAviso(`Se deshizo el último cambio de ${pedido.codigo}, sin reenviar WhatsApp.`, "info");
          } catch (e) {
            onAviso(`No se pudo deshacer: ${e instanceof Error ? e.message : "error"}`, "error");
          }
        }}
      />
    </article>
  );
}

function FormularioNuevoPedido({
  panel,
  onCerrar,
  onAviso,
  prellenado,
}: {
  panel: Panel;
  onCerrar: () => void;
  onAviso: (t: string, tipo?: "ok" | "error" | "info") => void;
  prellenado: Partial<Pedido>;
}) {
  const [f, setF] = useState<Partial<Pedido>>({
    especie: "Perro",
    peso: "0 – 10 kg",
    servicio: "Cremación individual",
    estadoPago: "No pagado",
    estado: "por_confirmar",
    ...prellenado,
  });
  const [error, setError] = useState("");
  const set = (k: keyof Pedido, v: unknown) => setF((prev) => ({ ...prev, [k]: v }));

  const codigoNormalizado = f.codigo ? normalizarCodigoNXT(f.codigo) : null;
  const codigoDuplicado =
    codigoNormalizado &&
    panel.datos?.pedidos.some((p) => p.codigo === codigoNormalizado);

  const guardar = async () => {
    if (!f.mascota?.trim() || !f.tutor?.trim() || !f.telefono?.trim()) {
      setError("Completa al menos nombre de la mascota, tutor y teléfono.");
      return;
    }
    if (f.codigo && !esCodigoNXTValido(f.codigo)) {
      setError("El código debe tener el formato NXT-XXXX-XXXX (sin 0/O ni 1/I/L). Déjalo vacío para generar uno nuevo.");
      return;
    }
    if (codigoDuplicado) {
      setError(`Ese código ya existe en otro pedido (${codigoNormalizado}). Revisa que no sea un duplicado.`);
      return;
    }
    try {
      const creado = await panel.crearPedido({
        ...f,
        codigo: codigoNormalizado || undefined,
        origen: f.origen || "manual",
      });
      onAviso(
        `Pedido ${creado.codigo} guardado en «Por confirmar». Pasa a Pedidos activos al presionar «Confirmar pedido», que envía el mensaje oficial de confirmación.`
      );
      onCerrar();
    } catch (e) {
      setError(`No se pudo guardar: ${e instanceof Error ? e.message : "error desconocido"}`);
    }
  };

  return (
    <ModalFormulario titulo="Nuevo pedido" onCerrar={onCerrar}>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Entra a la bandeja «Por confirmar». Solo pasa a Pedidos activos cuando se envía el
          mensaje oficial de «Pedido confirmado».
        </p>
        <div className="mt-4 grid gap-3">
          <Campo
            etiqueta="Código del cliente (opcional)"
            ayuda="Pega el código NXT-XXXX-XXXX que el cliente recibió por WhatsApp y en su nota PDF. Vacío = se genera uno nuevo."
          >
            <input
              className={claseInput}
              value={f.codigo || ""}
              onChange={(e) => set("codigo", e.target.value)}
              placeholder="NXT-XXXX-XXXX"
              autoCapitalize="characters"
            />
          </Campo>
          {codigoDuplicado && (
            <Aviso tipo="error" texto={`Ese código ya existe en otro pedido (${codigoNormalizado}).`} />
          )}
          <Campo etiqueta="Nombre de la mascota">
            <input className={claseInput} value={f.mascota || ""} onChange={(e) => set("mascota", e.target.value)} />
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Especie">
              <select className={claseInput} value={f.especie} onChange={(e) => set("especie", e.target.value)}>
                {ESPECIES.map((e) => (
                  <option key={e}>{e}</option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="Peso">
              <select className={claseInput} value={f.peso} onChange={(e) => set("peso", e.target.value)}>
                {PESOS.map((e) => (
                  <option key={e}>{e}</option>
                ))}
              </select>
            </Campo>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Raza">
              <input className={claseInput} value={f.raza || ""} onChange={(e) => set("raza", e.target.value)} />
            </Campo>
            <Campo etiqueta="Color">
              <input className={claseInput} value={f.color || ""} onChange={(e) => set("color", e.target.value)} />
            </Campo>
          </div>
          <Campo etiqueta="Servicio">
            <select className={claseInput} value={f.servicio} onChange={(e) => set("servicio", e.target.value)}>
              {SERVICIOS.map((e) => (
                <option key={e}>{e}</option>
              ))}
            </select>
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Urna">
              <input className={claseInput} value={f.urna || ""} onChange={(e) => set("urna", e.target.value)} />
            </Campo>
            <Campo etiqueta="Color de vinilo">
              <select className={claseInput} value={f.colorVinilo || ""} onChange={(e) => set("colorVinilo", e.target.value)}>
                {VINILOS.map((e) => (
                  <option key={e} value={e}>
                    {e || "Sin vinilo"}
                  </option>
                ))}
              </select>
            </Campo>
          </div>
          <label className="flex min-h-12 items-center gap-3 rounded-2xl border border-slate-200 px-4 py-3 dark:border-slate-600">
            <input
              type="checkbox"
              className="h-5 w-5 accent-emerald-500"
              checked={Boolean(f.paquetePlus)}
              onChange={(e) => set("paquetePlus", e.target.checked)}
            />
            <span className="text-sm font-semibold">Paquete Plus (vinilo premium, cuadro con foto, marco e iconos)</span>
          </label>
          <Campo etiqueta="Dedicatoria para el certificado (máx. 60 caracteres)">
            <input
              className={claseInput}
              maxLength={60}
              value={f.dedicatoria || ""}
              onChange={(e) => set("dedicatoria", e.target.value)}
            />
            <span className="mt-1 block text-right text-xs text-slate-400">{(f.dedicatoria || "").length}/60</span>
          </Campo>
          <Campo etiqueta="Nombre del tutor">
            <input className={claseInput} value={f.tutor || ""} onChange={(e) => set("tutor", e.target.value)} />
          </Campo>
          <Campo etiqueta="Teléfono / WhatsApp del tutor">
            <input
              className={claseInput}
              inputMode="tel"
              value={f.telefono || ""}
              onChange={(e) => set("telefono", e.target.value)}
              placeholder="55 1234 5678"
            />
          </Campo>
          <Campo etiqueta="Dirección de recolección / entrega">
            <textarea className={claseInput} rows={2} value={f.direccion || ""} onChange={(e) => set("direccion", e.target.value)} />
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Estado de pago">
              <select className={claseInput} value={f.estadoPago} onChange={(e) => set("estadoPago", e.target.value)}>
                {PAGOS.map((e) => (
                  <option key={e}>{e}</option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="Total (MXN)">
              <input
                className={claseInput}
                inputMode="numeric"
                value={f.total ?? ""}
                onChange={(e) => set("total", e.target.value === "" ? null : Number(e.target.value))}
              />
            </Campo>
          </div>
          {error && <Aviso tipo="error" texto={error} />}
          <div className="grid grid-cols-2 gap-3">
            <button onClick={onCerrar} className="min-h-14 rounded-2xl border border-slate-300 px-4 py-3 font-semibold dark:border-slate-600">
              Cancelar
            </button>
            <button onClick={guardar} className="min-h-14 rounded-2xl bg-emerald-500 px-4 py-3 font-bold text-white active:bg-emerald-600">
              Guardar pedido
            </button>
          </div>
        </div>
    </ModalFormulario>
  );
}

export default function PedidosTab({ panel }: { panel: Panel }) {
  const [busqueda, setBusqueda] = useState("");
  const [filtroEstado, setFiltroEstado] = useState<string>("activos");
  const [mostrarForm, setMostrarForm] = useState(false);
  const [prellenado, setPrellenado] = useState<Partial<Pedido>>({});
  const [aviso, mostrarAviso] = useAvisoTemporal();
  const [avisoPdf, setAvisoPdf] = useState("");
  const inputPdf = useRef<HTMLInputElement>(null);

  const pedidos = panel.datos?.pedidos || [];
  const porConfirmar = pedidos.filter((p) => p.estado === "por_confirmar");
  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return pedidos.filter((p) => {
      // «Por confirmar» se muestra solo en su bandeja, nunca duplicado aquí.
      if (p.estado === "por_confirmar") return false;
      if (filtroEstado === "activos" && p.estado === "finalizado") return false;
      if (filtroEstado === "finalizado" && p.estado !== "finalizado") return false;
      if (
        filtroEstado !== "activos" &&
        filtroEstado !== "todos" &&
        filtroEstado !== "finalizado" &&
        p.estado !== (filtroEstado as EstadoPedido)
      )
        return false;
      if (!q) return true;
      return (
        p.codigo.toLowerCase().includes(q) ||
        p.mascota.toLowerCase().includes(q) ||
        p.tutor.toLowerCase().includes(q) ||
        p.telefono.includes(q)
      );
    });
  }, [pedidos, busqueda, filtroEstado]);

  const subirPdf = async (archivo: File) => {
    setAvisoPdf("Leyendo la nota de remisión en tu navegador…");
    const resultado = await leerNotaRemisionPdf(archivo);
    setPrellenado(resultado.campos);
    setAvisoPdf(resultado.aviso);
    setMostrarForm(true);
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => {
            setPrellenado({});
            setAvisoPdf("");
            setMostrarForm(true);
          }}
          className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3 text-base font-bold text-white shadow-sm active:bg-emerald-600"
        >
          <Plus className="h-5 w-5" aria-hidden /> Nuevo pedido
        </button>
        <button
          onClick={() => inputPdf.current?.click()}
          className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-emerald-500 px-5 py-3 text-base font-bold text-emerald-700 dark:text-emerald-300"
        >
          <FileText className="h-5 w-5" aria-hidden /> Leer nota de remisión PDF
        </button>
        <input
          ref={inputPdf}
          type="file"
          accept="application/pdf"
          className="hidden"
          onChange={(e) => {
            const a = e.target.files?.[0];
            if (a) void subirPdf(a);
            e.target.value = "";
          }}
        />
      </div>
      {avisoPdf && <Aviso tipo="info" texto={avisoPdf} />}
      {aviso.texto && <Aviso tipo={aviso.tipo} texto={aviso.texto} />}

      {porConfirmar.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-base font-bold">
            Bandeja «Por confirmar» ({porConfirmar.length})
          </h2>
          <p className="-mt-2 text-sm text-slate-500 dark:text-slate-400">
            Aquí llegan los pedidos del configurador y las consultas. Ningún mensaje de dudas o
            precios crea un pedido activo: pasa a Pedidos activos solo al enviar el mensaje
            oficial de «Pedido confirmado».
          </p>
          {porConfirmar.map((p) => (
            <TarjetaPedido key={p.id} pedido={p} panel={panel} onAviso={mostrarAviso} />
          ))}
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-[1fr_220px]">
        <input
          className={claseInput}
          placeholder="Buscar por código NXT, mascota, tutor o teléfono…"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
        <select className={claseInput} value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}>
          <option value="activos">Pedidos activos</option>
          <option value="todos">Todos</option>
          {ESTADOS.filter((e) => e.id !== "por_confirmar").map((e) => (
            <option key={e.id} value={e.id}>
              {e.etiqueta}
            </option>
          ))}
        </select>
      </div>

      <h2 className="text-base font-bold">Pedidos ({visibles.length})</h2>
      {visibles.length === 0 && (
        <p className="rounded-3xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-600 dark:text-slate-400">
          No hay pedidos con ese filtro. Cuando confirmes uno de la bandeja «Por confirmar»,
          aparecerá aquí con su botón de siguiente paso.
        </p>
      )}
      <div className="space-y-3">
        {visibles.map((p) => (
          <TarjetaPedido key={p.id} pedido={p} panel={panel} onAviso={mostrarAviso} />
        ))}
      </div>

      {mostrarForm && (
        <FormularioNuevoPedido
          panel={panel}
          prellenado={prellenado}
          onCerrar={() => setMostrarForm(false)}
          onAviso={mostrarAviso}
        />
      )}
    </section>
  );
}
