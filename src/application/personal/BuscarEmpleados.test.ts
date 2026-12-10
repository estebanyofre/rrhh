import { expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { unUsuario } from "@/testing/usuario";
import { crearBuscarEmpleadosParaSeleccion } from "./BuscarEmpleados";

function lector() {
  return {
    buscar: vi.fn(async () => ({
      resultados: [{ id: "9", legajo: "0042", apellido: "Paz", nombres: "Ana" }],
      total: 1,
      pagina: 1,
      paginas: 1,
    })),
  };
}

it("M1.1 · RN-AUT-03: sin el permiso del propósito no se consulta ningún legajo", async () => {
  const datos = lector();
  const buscar = crearBuscarEmpleadosParaSeleccion(datos);
  const empleado = unUsuario({ perfil: "EMPLEADO" });

  await expect(buscar(empleado, "faltas", "ana", 1)).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(datos.buscar).not.toHaveBeenCalled();
});

it("M1.1 · RN-AUT-03: vacaciones exige solicitar o aprobar; Finanzas no busca empleados para ese formulario", async () => {
  const datos = lector();
  const buscar = crearBuscarEmpleadosParaSeleccion(datos);

  await expect(buscar(unUsuario({ perfil: "FINANZAS" }), "vacaciones", "ana", 1))
    .rejects.toBeInstanceOf(DomainError);
  expect(datos.buscar).not.toHaveBeenCalled();

  // Un jefe de unidad solo puede aprobar: el buscador de solicitudes también es suyo.
  await expect(buscar(unUsuario({ perfil: "JEFE_UNIDAD", unidades: [1] }), "vacaciones", "ana", 1))
    .resolves.toMatchObject({ total: 1 });
  expect(datos.buscar).toHaveBeenCalledTimes(1);
});

it("M1.1 · RN-AUT-03: la invitación exige usuarios:administrar y un perfil que puede invitar (ADMIN o RRHH)", async () => {
  const datos = lector();
  const buscar = crearBuscarEmpleadosParaSeleccion(datos);

  await expect(buscar(unUsuario({ perfil: "RRHH" }), "invitacion", "ana", 1))
    .resolves.toMatchObject({ total: 1 });

  const jefeConPermisoTeorico = unUsuario({ perfil: "JEFE_UNIDAD", permisos: ["usuarios:administrar"], unidades: [1] });
  await expect(buscar(jefeConPermisoTeorico, "invitacion", "ana", 1))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(datos.buscar).toHaveBeenCalledTimes(1);
});

it("M1.1: con permiso delega recortado, con página válida y tamaño de página fijo", async () => {
  const datos = lector();
  const buscar = crearBuscarEmpleadosParaSeleccion(datos);
  const jefe = unUsuario({ perfil: "JEFE_UNIDAD", unidades: [1] });

  await buscar(jefe, "faltas", "  ana  ", 0);
  expect(datos.buscar).toHaveBeenCalledWith(jefe, "faltas", "ana", 1, 10);

  await buscar(jefe, "sanciones", "0042", 3);
  expect(datos.buscar).toHaveBeenLastCalledWith(jefe, "sanciones", "0042", 3, 10);
});
