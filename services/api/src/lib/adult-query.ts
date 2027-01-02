import { z } from "zod";

/** Los listados públicos esconden lo +18 salvo que se pida: quien se olvida del parámetro no lo muestra (spec 001). */
export const adultQuery = z
  .literal("true")
  .optional()
  .describe("Incluir lo que es solo para mayores de 18. La app lo manda solo si la persona cargó su fecha de nacimiento y es mayor. Sin esto no viene");
