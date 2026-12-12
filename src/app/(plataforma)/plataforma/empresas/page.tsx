import { redirect } from "next/navigation";

/** El listado vive en el resumen de plataforma (TK-39). */
export default function EmpresasPlataformaPage(): never {
  redirect("/plataforma");
}
