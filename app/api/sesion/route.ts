import { NextResponse } from "next/server";
import {
  COOKIE_SESION,
  cookieDeRequest,
  crearSesion,
  modoRealServidor,
  opcionesCookieSesion,
  passwordConfigurada,
  passwordCorrecta,
  sesionValida,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

// Sesión del trabajador.
// GET    : estado (demo / falta contraseña / requiere login / autenticado)
// POST   : iniciar sesión con PANEL_PASSWORD -> cookie httpOnly firmada
// DELETE : cerrar sesión

export async function GET(req: Request) {
  const real = modoRealServidor();
  return NextResponse.json({
    modoReal: real,
    faltaPanelPassword: real && !passwordConfigurada(),
    requiereLogin: real && passwordConfigurada(),
    autenticado: !real || sesionValida(cookieDeRequest(req)),
  });
}

export async function POST(req: Request) {
  if (!modoRealServidor()) {
    return NextResponse.json({
      ok: true,
      demo: true,
      mensaje: "Modo demostración: no se requiere contraseña.",
    });
  }
  if (!passwordConfigurada()) {
    return NextResponse.json(
      {
        error:
          "Panel cerrado por seguridad: falta configurar PANEL_PASSWORD en las variables de entorno del servidor (Vercel).",
        faltaPanelPassword: true,
      },
      { status: 503 }
    );
  }
  const cuerpo = (await req.json().catch(() => ({}))) as { password?: string };
  if (!passwordCorrecta(cuerpo.password || "")) {
    return NextResponse.json(
      { error: "Contraseña incorrecta. Revisa e inténtalo de nuevo." },
      { status: 401 }
    );
  }
  const sesion = crearSesion();
  if (!sesion) {
    return NextResponse.json({ error: "No se pudo crear la sesión." }, { status: 500 });
  }
  const respuesta = NextResponse.json({ ok: true });
  respuesta.cookies.set(COOKIE_SESION, sesion, opcionesCookieSesion());
  return respuesta;
}

export async function DELETE() {
  const respuesta = NextResponse.json({ ok: true });
  respuesta.cookies.set(COOKIE_SESION, "", { ...opcionesCookieSesion(), maxAge: 0 });
  return respuesta;
}
