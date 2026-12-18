import * as XLSX from "xlsx";

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/\s+/g, " ");
}

const FIELD_ALIASES: Record<
  "email" | "firstname" | "lastname" | "phone",
  string[]
> = {
  email: ["email", "e-mail", "courriel"],
  firstname: ["first name", "firstname", "first", "prénom", "prenom"],
  lastname: ["last name", "lastname", "last", "nom de famille", "nom"],
  phone: ["phone", "telephone", "tel", "mobile", "téléphone"],
};

function getField(
  row: Record<string, unknown>,
  field: keyof typeof FIELD_ALIASES
): string {
  const aliases = FIELD_ALIASES[field].map(normalizeHeader);
  for (const k of Object.keys(row)) {
    const nk = normalizeHeader(k);
    if (aliases.includes(nk)) {
      return String(row[k] ?? "").trim();
    }
  }
  return "";
}

export type ParsedContactRow = {
  email: string;
  firstname: string | null;
  lastname: string | null;
  phone: string | null;
};

export function parseContactsImportFile(buffer: ArrayBuffer): {
  rows: ParsedContactRow[];
  parseError?: string;
} {
  try {
    const workbook = XLSX.read(buffer, { type: "array" });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      return { rows: [], parseError: "Empty file" };
    }
    const sheet = workbook.Sheets[sheetName];
    const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: "",
    });
    const rows = json.map((row) => ({
      email: getField(row, "email"),
      firstname: getField(row, "firstname") || null,
      lastname: getField(row, "lastname") || null,
      phone: getField(row, "phone") || null,
    }));
    return { rows };
  } catch (e: unknown) {
    return {
      rows: [],
      parseError: e instanceof Error ? e.message : "Failed to parse file",
    };
  }
}
