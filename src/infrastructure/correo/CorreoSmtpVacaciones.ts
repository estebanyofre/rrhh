import nodemailer, { type Transporter } from "nodemailer";
import type { AvisoSolicitudVacaciones, ProveedorCorreoVacaciones } from "@/application/vacaciones/ResolverSolicitudesVacaciones";

const fecha = (iso: string) => iso.split("-").reverse().join("/");

/** T7.2: aviso de resolución de vacaciones por SMTP (Mailpit en local). */
export class CorreoSmtpVacaciones implements ProveedorCorreoVacaciones {
  constructor(
    private readonly transporte: Pick<Transporter, "sendMail">,
    private readonly remitente: string,
  ) {}

  async enviarAvisoSolicitud(aviso: AvisoSolicitudVacaciones): Promise<void> {
    const aprobada = aviso.resultado === "APROBADA";
    await this.transporte.sendMail({
      from: this.remitente,
      to: aviso.email,
      subject: aprobada ? "Tus vacaciones fueron aprobadas" : "Tu solicitud de vacaciones fue rechazada",
      text: [
        `Hola, ${aviso.nombres}:`,
        "",
        aprobada
          ? `Tu solicitud de vacaciones fue aprobada.`
          : `Tu solicitud de vacaciones fue rechazada. Motivo: ${aviso.motivo ?? ""}`,
        `Período: ${fecha(aviso.desde)} al ${fecha(aviso.hasta)} (${aviso.dias} días corridos).`,
        "",
        "Recursos Humanos",
      ].join("\n"),
    });
  }
}

/** Sin SMTP_HOST configurado no se envía correo (las resoluciones igual se guardan). */
export function correoVacacionesDesdeEntorno(
  entorno: Record<string, string | undefined> = process.env,
): ProveedorCorreoVacaciones | undefined {
  const host = entorno.SMTP_HOST;
  if (!host) return undefined;
  const puerto = Number(entorno.SMTP_PORT ?? "587");
  const transporte = nodemailer.createTransport({
    host,
    port: puerto,
    secure: entorno.SMTP_SECURE === "true" || puerto === 465,
    auth: entorno.SMTP_USER ? { user: entorno.SMTP_USER, pass: entorno.SMTP_PASS } : undefined,
  });
  return new CorreoSmtpVacaciones(transporte, entorno.SMTP_FROM ?? "RRHH <no-responder@rrhh.local>");
}
