import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { EmpleadoId } from "@/domain/shared/Ids";

export class ArchivosLegajoSupabase {
  constructor(private readonly storage: SupabaseClient["storage"]) {}

  async firmar(ruta: string, nombre: string): Promise<string> {
    const { data, error } = await this.storage.from("legajo-documentos")
      .createSignedUrl(ruta, 60, { download: nombre });
    if (error) throw error;
    return data.signedUrl;
  }

  async subir(empleado: EmpleadoId, archivo: File): Promise<string> {
    const ruta = `${empleado}/${randomUUID()}`;
    const { error } = await this.storage.from("legajo-documentos").upload(ruta, archivo, {
      contentType: archivo.type, upsert: false,
    });
    if (error) throw error;
    return ruta;
  }

  async borrar(ruta: string): Promise<void> {
    const { error } = await this.storage.from("legajo-documentos").remove([ruta]);
    if (error) throw error;
  }
}
