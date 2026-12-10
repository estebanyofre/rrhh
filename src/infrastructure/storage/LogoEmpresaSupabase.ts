import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { EmpresaId } from "@/domain/shared/Ids";

/** Bucket privado con el logo de la empresa (migración datos_comerciales_empresa). */
export class LogoEmpresaSupabase {
  constructor(private readonly storage: SupabaseClient["storage"]) {}

  async subir(empresa: EmpresaId, archivo: File): Promise<string> {
    const ruta = `${empresa}/${randomUUID()}`;
    const { error } = await this.storage.from("empresa-logo").upload(ruta, archivo, {
      contentType: archivo.type, upsert: false,
    });
    if (error) throw error;
    return ruta;
  }

  /** URL firmada para mostrar el logo en la pantalla de configuración. */
  async firmar(ruta: string): Promise<string> {
    const { data, error } = await this.storage.from("empresa-logo").createSignedUrl(ruta, 300);
    if (error) throw error;
    return data.signedUrl;
  }

  async borrar(ruta: string): Promise<void> {
    const { error } = await this.storage.from("empresa-logo").remove([ruta]);
    if (error) throw error;
  }
}
