import PostVentaManagementService from "./postVentaManagementService";
import { fitTextToColumn, describeGraphError, escapeODataString } from "./ticketFieldRules";

// Datos reales del ticket que fallaba (ST 2611-1223, Migración).
const ALCANCE_2611_1223 =
  "El cliente requiere que se quiten los equipos de dos puertas con control de acceso en la SODA debido a remodelaciones, los cables deben quedar en el cielo razo.\n" +
  "SE DEBE ESPERAR A QUE EL CLIENTE SOLICITE LA VISITA (leer seguidilla de correos adjunta)";

const TICKET_2611_1223 = {
  st: "2611-1223",
  scope: ALCANCE_2611_1223,
  siteId: "57",
  systemId: "4",
  type: "Instalación Menor",
  link: "",
  waitingEquiment: false,
};

const singleLine = (maxLength = 255) => ({ name: "alcance", text: { allowMultipleLines: false, maxLength } });
const multiLine = () => ({ name: "alcance", text: { allowMultipleLines: true, linesForEditing: 6 } });

const createService = ({ columns = [], existingItems = [], postError = null } = {}) => {
  const calls = [];
  const client = {
    api(path) {
      const call = { path };
      calls.push(call);
      const req = {
        header: () => req,
        filter: (f) => {
          call.filter = f;
          return req;
        },
        get: async () => (path.endsWith("/columns") ? { value: columns } : { value: existingItems }),
        post: async (body) => {
          call.body = body;
          if (postError) throw postError;
          return { id: "999", fields: body.fields };
        },
      };
      return req;
    },
  };
  const service = new PostVentaManagementService(
    { getAllAccounts: () => [] },
    { general: { lists: { controlPV: "Control PV" } }, admins: {} }
  );
  service.siteId = "site";
  service.client = client;
  return { service, calls };
};

const postedFields = (calls) => calls.find((c) => c.body)?.body.fields;

describe("fitTextToColumn", () => {
  it("cambia saltos de línea por espacio en columnas de una línea", () => {
    expect(fitTextToColumn("línea 1\r\n  línea 2\n\nlínea 3", singleLine(), "alcance")).toBe(
      "línea 1 línea 2 línea 3"
    );
  });

  it("mantiene los saltos de línea en columnas multilínea", () => {
    expect(fitTextToColumn(ALCANCE_2611_1223, multiLine(), "alcance")).toBe(ALCANCE_2611_1223);
  });

  it("da un mensaje claro si el texto supera el máximo de la columna", () => {
    expect(() => fitTextToColumn("x".repeat(300), singleLine(255), "alcance")).toThrow(
      "El alcance tiene 300 caracteres y SharePoint permite máximo 255"
    );
  });

  it("no toca el texto si no se conoce la columna", () => {
    expect(fitTextToColumn(ALCANCE_2611_1223, null, "alcance")).toBe(ALCANCE_2611_1223);
  });
});

describe("createServiceTicket con el ST 2611-1223", () => {
  it("envía el alcance en una sola línea si la columna es de una línea", async () => {
    const { service, calls } = createService({ columns: [singleLine(255)] });
    await service.createServiceTicket(TICKET_2611_1223);

    const fields = postedFields(calls);
    expect(fields.alcance).not.toMatch(/[\r\n]/);
    expect(fields.alcance).toBe(ALCANCE_2611_1223.replace("\n", " "));
    expect(fields.alcance.length).toBeLessThanOrEqual(255);
    expect(fields.Title).toBe("2611-1223");
  });

  it("conserva el salto de línea si la columna es multilínea", async () => {
    const { service, calls } = createService({ columns: [multiLine()] });
    await service.createServiceTicket(TICKET_2611_1223);
    expect(postedFields(calls).alcance).toBe(ALCANCE_2611_1223);
  });

  it("avisa si el ST ya existe cuando Title exige valores únicos, sin intentar crear", async () => {
    const { service, calls } = createService({
      columns: [{ name: "Title", enforceUniqueValues: true }, multiLine()],
      existingItems: [{ id: "120" }],
    });
    await expect(service.createServiceTicket(TICKET_2611_1223)).rejects.toThrow(
      "Ya existe un ticket con el ST 2611-1223"
    );
    expect(calls.find((c) => c.filter).filter).toBe("fields/Title eq '2611-1223'");
    expect(postedFields(calls)).toBeUndefined();
  });

  it("sigue creando el ticket si no se pueden leer las columnas", async () => {
    const { service, calls } = createService();
    service.client.api = ((original) => (path) => {
      const req = original(path);
      if (path.endsWith("/columns")) req.get = async () => Promise.reject(new Error("403"));
      return req;
    })(service.client.api.bind(service.client));

    await service.createServiceTicket(TICKET_2611_1223);
    expect(postedFields(calls).alcance).toBe(ALCANCE_2611_1223);
  });

  it("incluye estado y código de Graph en el mensaje de error", async () => {
    const graphError = Object.assign(new Error("Invalid request"), {
      statusCode: 400,
      code: "invalidRequest",
    });
    const { service } = createService({ columns: [multiLine()], postError: graphError });
    await expect(service.createServiceTicket(TICKET_2611_1223)).rejects.toThrow(
      "Error al crear el ticket en SharePoint: Invalid request (HTTP 400, invalidRequest)"
    );
  });
});

describe("utilidades", () => {
  it("escapa comillas simples para OData", () => {
    expect(escapeODataString("O'Brien")).toBe("O''Brien");
  });

  it("usa el detalle interno del body si existe", () => {
    const err = {
      message: "Invalid request",
      statusCode: 400,
      body: JSON.stringify({ error: { message: "Field 'X' is not recognized" } }),
    };
    expect(describeGraphError(err)).toBe("Invalid request — Field 'X' is not recognized (HTTP 400)");
  });
});
