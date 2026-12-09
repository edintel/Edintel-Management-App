// Reglas para que los valores de un ticket cumplan con la definición real de
// las columnas de la lista "Control PV" en SharePoint. Graph responde un 400
// genérico ("Invalid request") cuando un valor no cumple, sin decir el campo.

export const findColumn = (columns, name) =>
  (columns || []).find((col) => col.name === name) || null;

/**
 * Ajusta un texto a la columna de SharePoint donde se va a guardar:
 * - Columna de una sola línea: los saltos de línea se cambian por espacios.
 * - Si supera el máximo de caracteres de la columna, lanza un error claro.
 * Si no se conoce la columna, devuelve el texto tal cual.
 */
export const fitTextToColumn = (value, column, label) => {
  const text = (value ?? "").toString();
  const textDef = column?.text;
  if (!textDef) return text;

  const isSingleLine = textDef.allowMultipleLines === false;
  const fitted = isSingleLine
    ? text.replace(/[ \t]*(\r\n|\r|\n)+[ \t]*/g, " ").trim()
    : text;

  const maxLength = isSingleLine ? textDef.maxLength || 255 : textDef.maxLength;
  if (maxLength > 0 && fitted.length > maxLength) {
    throw new Error(
      `El ${label} tiene ${fitted.length} caracteres y SharePoint permite máximo ${maxLength}. ` +
        `Acórtelo y adjunte el detalle como documento.`
    );
  }

  return fitted;
};

/** Escapa comillas simples para un $filter de OData. */
export const escapeODataString = (value) => (value ?? "").toString().replace(/'/g, "''");

/** Mensaje legible a partir de un GraphError (status, código y detalle). */
export const describeGraphError = (error) => {
  const status = error?.statusCode || error?.status;
  const code = error?.code;
  let detail = error?.message || "Error desconocido";
  try {
    const body = typeof error?.body === "string" ? JSON.parse(error.body) : error?.body;
    const inner = body?.error?.innerError?.message || body?.error?.message;
    if (inner && inner !== detail) detail = `${detail} — ${inner}`;
  } catch {
    /* el body no es JSON: usar solo el mensaje */
  }
  const prefix = [status && `HTTP ${status}`, code].filter(Boolean).join(", ");
  return prefix ? `${detail} (${prefix})` : detail;
};
