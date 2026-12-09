/** UC-30: cuenta las líneas bloqueadas y con advertencia de una generación. */
export function resumirGeneracion(lineas: readonly { readonly estado: "OK" | "ADVERTENCIA" | "BLOQUEADA" }[]) {
  let bloqueadas = 0;
  let advertencias = 0;
  for (const linea of lineas) {
    if (linea.estado === "BLOQUEADA") bloqueadas++;
    if (linea.estado === "ADVERTENCIA") advertencias++;
  }
  return { bloqueadas, advertencias };
}
