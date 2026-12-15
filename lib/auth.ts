import crypto from "crypto";
import { NextResponse } from "next/server";
import { supabaseServidor } from "./supabase-server";

// ---------------------------------------------------------------------------
// Acceso del trabajador al panel (solo servidor).
//
// - Modo real (Supabase configurado con service_role): se exige la
//   contraseña de PANEL_PASSWORD. Sin PANEL_PASSWORD el panel queda
//   CERRADO (fail-closed): las API internas responden 503 y la pantalla
//   explica qué falta configurar. Nunca se exponen datos reales sin login.
// - Modo demostración (sin Supabase): acceso libre con insignia demo,
//   como antes; no hay datos reales que proteger.
// - Sesión: cookie httpOnly firmada con HMAC-SHA256, expira a los 7 días.
//   La llave de firma es PANEL_SESSION_SECRET; si falta, se deriva de
//   PANEL_PASSWORD con SHA-256 y un prefijo fijo (documentado en README:
//   cambiar la contraseña invalida las sesiones abiertas).
// ---------------------------------------------------------------------------

export const COOKIE_SESION = "nextli_panel_sesion";
export const SESION_DIAS = 7;

export function modoRealServidor(): boolean {
  return supabaseServidor() !== null;
}

export function passwordConfigurada(): boolean {
  return Boolean(process.env.PANEL_PASSWORD);
}

function llaveFirma(): Buffer | null {
  const secreto = process.env.PANEL_SESSION_SECRET || "";
  if (secreto) return Buffer.from(secreto, "utf8");
  const password = process.env.PANEL_PASSWORD || "";
  if (!password) return null;
  return crypto
    .createHash("sha256")
    .update("nextli-panel-sesion-v1:" + password, "utf8")
    .digest();
}

function firmar(datos: string): string | null {
  const llave = llaveFirma();
  if (!llave) return null;
  return crypto.createHmac("sha256", llave).update(datos, "utf8").digest("hex");
}

/** Crea el valor de la cookie de sesión (payload.expiración + firma HMAC). */
export function crearSesion(): string | null {
  const exp = Date.now() + SESION_DIAS * 24 * 3600_000;
  const payload = Buffer.from(JSON.stringify({ rol: "trabajador", exp }), "utf8").toString(
    "base64url"
  );
  const firma = firmar(payload);
  if (!firma) return null;
  return `${payload}.${firma}`;
}

export function sesionValida(valorCookie: string | null | undefined): boolean {
  if (!valorCookie) return false;
  const [payload, firma] = valorCookie.split(".");
  if (!payload || !firma) return false;
  const esperada = firmar(payload);
  if (!esperada) return false;
  const a = Buffer.from(esperada);
  const b = Buffer.from(firma);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const datos = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      exp?: number;
    };
    return typeof datos.exp === "number" && datos.exp > Date.now();
  } catch {
    return false;
  }
}

/** Comparación de contraseña en tiempo constante (hash contra hash). */
export function passwordCorrecta(intento: string): boolean {
  const real = process.env.PANEL_PASSWORD || "";
  if (!real || !intento) return false;
  const a = crypto.createHash("sha256").update(real, "utf8").digest();
  const b = crypto.createHash("sha256").update(intento, "utf8").digest();
  return crypto.timingSafeEqual(a, b);
}

export function cookieDeRequest(req: Request): string | null {
  const header = req.headers.get("cookie") || "";
  for (const parte of header.split(";")) {
    const [nombre, ...resto] = parte.trim().split("=");
    if (nombre === COOKIE_SESION) return decodeURIComponent(resto.join("="));
  }
  return null;
}

export function opcionesCookieSesion(): {
  httpOnly: true;
  sameSite: "lax";
  path: string;
  maxAge: number;
  secure: boolean;
} {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESION_DIAS * 24 * 3600,
    secure: process.env.NODE_ENV === "production",
  };
}

/**
 * Guardia de las API internas. Devuelve null si se puede continuar o una
 * respuesta de error lista para regresar:
 * - demo: continúa (acceso libre, sin datos reales).
 * - real sin PANEL_PASSWORD: 503 fail-closed.
 * - real sin sesión válida: 401.
 */
export function exigirSesion(req: Request): NextResponse | null {
  if (!modoRealServidor()) return null;
  if (!passwordConfigurada()) {
    return NextResponse.json(
      {
        error:
          "Panel cerrado por seguridad: falta configurar PANEL_PASSWORD en las variables de entorno del servidor (Vercel). Sin esa contraseña no se muestran datos reales.",
        faltaPanelPassword: true,
      },
      { status: 503 }
    );
  }
  if (!sesionValida(cookieDeRequest(req))) {
    return NextResponse.json(
      { error: "Sesión no válida. Inicia sesión en el panel para continuar." },
      { status: 401 }
    );
  }
  return null;
}
