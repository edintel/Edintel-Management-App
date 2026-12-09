import { sanitizeFileName, encodeDrivePath } from "./fileNameUtils";
import PostVentaManagementService from "../modules/postVentaManagement/components/services/postVentaManagementService";

// Caso real: ST 2611-1223 (Migración), con la seguidilla de correos adjunta.
const TICKET = { id: "901", stNumber: "2611-1223", siteId: "s1" };
const SITE = { id: "s1", name: "Migración y extrajería", buildingId: "b1" };
const BUILDING = { id: "b1", name: "Migración Uruca", companyId: "c1" };
const COMPANY = { id: "c1", name: "Migración" };

const createFakeClient = () => {
  const calls = [];
  const client = {
    calls,
    api(path) {
      const call = { path, method: null };
      calls.push(call);
      const req = {
        header: () => req,
        get: async () => {
          call.method = "GET";
          return {}; // carpeta ya existe
        },
        put: async () => {
          call.method = "PUT";
          return { id: "drive-item-1" };
        },
        post: async (body) => {
          call.method = "POST";
          call.body = body;
          return { id: "list-item-1" };
        },
      };
      return req;
    },
  };
  return client;
};

const createService = () => {
  const service = new PostVentaManagementService(
    { getAllAccounts: () => [] },
    {
      general: { lists: { docs: "docs-list" } },
      admins: { siteId: "admin-site", driveId: "admin-drive", lists: { docsAdmins: "admin-docs-list" } },
    }
  );
  service.siteId = "main-site";
  service.driveId = "main-drive";
  service.client = createFakeClient();
  service.getTicketById = async () => TICKET;
  service.getSiteById = async () => SITE;
  service.getBuildingById = async () => BUILDING;
  service.getCompanyById = async () => COMPANY;
  return service;
};

// Reproduce lo que hace fetch con la URL que arma la librería de Graph.
const toRequestUrl = (path) => new URL(`https://graph.microsoft.com/v1.0${path}`);

describe("sanitizeFileName", () => {
  it("reemplaza caracteres que SharePoint o la URL no aceptan", () => {
    expect(sanitizeFileName('RE: Solicitud #45 / 100% "urgente"?')).toBe(
      "RE_ Solicitud _45 _ 100_ _urgente__"
    );
  });

  it("conserva tildes, ñ, guiones y paréntesis", () => {
    expect(sanitizeFileName("Migración y extranjería (año 2026) - 2611-1223")).toBe(
      "Migración y extranjería (año 2026) - 2611-1223"
    );
  });

  it("quita puntos y espacios finales y usa el respaldo si queda vacío", () => {
    expect(sanitizeFileName("correo.  ")).toBe("correo");
    expect(sanitizeFileName(" . ", "respaldo")).toBe("respaldo");
    expect(sanitizeFileName(undefined, "respaldo")).toBe("respaldo");
  });

  it("limita la longitud", () => {
    expect(sanitizeFileName("a".repeat(500)).length).toBe(120);
  });
});

describe("encodeDrivePath", () => {
  it("codifica cada segmento sin tocar las barras", () => {
    expect(encodeDrivePath("/Boletas ST/Migración/a#b.msg")).toBe(
      "/Boletas%20ST/Migraci%C3%B3n/a%23b.msg"
    );
  });
});

describe("uploadTicketDocument con el ST 2611-1223", () => {
  it("sube la seguidilla de correos aunque el nombre tenga # o :", async () => {
    const service = createService();
    const file = { name: "RE: Solicitud #45 visita SODA.msg", size: 50 * 1024 };

    const result = await service.uploadTicketDocument(
      TICKET.id,
      file,
      "administrative",
      "RE: Solicitud #45 visita SODA - 1234567890123456"
    );

    const upload = service.client.calls.find((c) => c.method === "PUT");
    const url = toRequestUrl(upload.path);

    // Antes: el "#" cortaba la URL (fragmento) y el ":" rompía la sintaxis root:{ruta}:
    expect(url.hash).toBe("");
    expect(upload.path.endsWith(":/content")).toBe(true);
    expect(decodeURIComponent(url.pathname)).toBe(
      "/v1.0/sites/admin-site/drives/admin-drive/root:" +
        "/Boletas ST/Migración/Migración Uruca/Migración y extrajería/2611-1223/" +
        "RE_ Solicitud _45 visita SODA - 1234567890123456.msg:/content"
    );
    expect(result.fileName).toBe("RE_ Solicitud _45 visita SODA - 1234567890123456.msg");
  });

  it("no cambia los nombres que ya eran válidos", async () => {
    const service = createService();
    const result = await service.uploadTicketDocument(
      TICKET.id,
      { name: "foto.jpg", size: 1000 },
      "image",
      "image - 1"
    );
    expect(result.fileName).toBe("image - 1.jpg");
  });
});
