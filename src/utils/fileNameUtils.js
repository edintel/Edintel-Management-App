// Utilidades para nombres y rutas de archivos en SharePoint / OneDrive (Graph).

// Caracteres que SharePoint no acepta en nombres de archivo ("*:<>?/\|),
// más # y % que rompen la URL de Graph si llegan sin codificar, y caracteres de control.
// eslint-disable-next-line no-control-regex
const INVALID_FILE_NAME_CHARS = /["*:<>?/\\|#%\u0000-\u001f]/g;

const MAX_FILE_NAME_LENGTH = 120;

/**
 * Limpia un nombre de archivo (sin extensión) para que SharePoint lo acepte.
 * Ej: "RE: Solicitud #45 / Migración" -> "RE_ Solicitud _45 _ Migración"
 */
export const sanitizeFileName = (name, fallback = "documento") => {
  const cleaned = (name ?? "")
    .toString()
    .replace(INVALID_FILE_NAME_CHARS, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_FILE_NAME_LENGTH)
    // SharePoint no permite nombres que terminen en punto o espacio
    .replace(/[.\s]+$/g, "")
    .trim();

  return cleaned || fallback;
};

/**
 * Codifica cada segmento de una ruta de drive para usarla en
 * /drives/{id}/root:{ruta}:/... — la librería de Graph no codifica la ruta.
 * Ej: "/Boletas ST/Migración/a#b.msg" -> "/Boletas%20ST/Migraci%C3%B3n/a%23b.msg"
 */
export const encodeDrivePath = (path) =>
  "/" +
  path
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/");
