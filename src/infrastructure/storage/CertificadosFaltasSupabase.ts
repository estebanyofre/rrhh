import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { IdDe } from "@/domain/shared/Ids";

export class CertificadosFaltasSupabase {
  constructor(private readonly storage: SupabaseClient["storage"]) {}

  async firmar(ruta: string, nombre: string, descargar: boolean): Promise<string> {
    const { data, error } = await this.storage.from("certificados-faltas")
      .createSignedUrl(ruta, 60, { download: descargar ? nombre : false });
    if (error) throw error;
    return data.signedUrl;
  }

  async subir(falta: IdDe<"Falta">, archivo: File): Promise<string> {
    const ruta = `${falta}/${randomUUID()}`;
    const { error } = await this.storage.from("certificados-faltas").upload(ruta, archivo, {
      contentType: archivo.type, upsert: false,
    });
    if (error) throw error;
    return ruta;
  }

  async borrar(ruta: string): Promise<void> {
    const { error } = await this.storage.from("certificados-faltas").remove([ruta]);
    if (error) throw error;
  }
}
