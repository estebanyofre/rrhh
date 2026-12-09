export interface EstadoAcceso {
  readonly error: string | null;
  readonly campo?: "email" | "password" | "general";
  /** Se devuelve para no perder lo que la persona ya escribió. */
  readonly email?: string;
}

export type AccionAcceso = (estado: EstadoAcceso, formData: FormData) => Promise<EstadoAcceso>;
