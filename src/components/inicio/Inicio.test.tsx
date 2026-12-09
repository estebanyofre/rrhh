import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { Inicio } from "./Inicio";

describe("Inicio", () => {
  it("UC-01: saluda a la persona y muestra su perfil", () => {
    render(<Inicio usuario={unUsuario({ perfil: "RRHH" })} />);

    expect(screen.getByRole("heading", { name: /Usuario/ })).toBeInTheDocument();
    expect(screen.getByText("Recursos Humanos")).toBeInTheDocument();
  });

  it("RN-AUT-03: sin permiso de organización no ofrece unidades", () => {
    render(<Inicio usuario={unUsuario({ perfil: "EMPLEADO" })} />);

    expect(screen.queryByRole("link", { name: /Unidades de negocio/ })).not.toBeInTheDocument();
  });

  it("muestra el acceso a las unidades cuando el perfil puede administrarlas", () => {
    render(<Inicio usuario={unUsuario({ perfil: "ADMIN" })} />);

    expect(screen.getByRole("link", { name: /Unidades de negocio/ })).toHaveAttribute(
      "href",
      "/administracion/unidades",
    );
  });
});
