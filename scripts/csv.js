// Small CSV reader and writer for the work log. Fields follow the usual
// quoting rules: wrap a field in quotes when it contains a comma, a quote,
// or a newline, and escape a quote by doubling it.

export function parseCsv(text) {
  const source = String(text).replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    const next = source[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char === "\r") {
      // Ignore CR. A following LF closes the row.
    } else {
      field += char;
    }
  }

  if (inQuotes) {
    throw new Error("Work log CSV has an unclosed quote.");
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ""));
}

export function rowsToObjects(text) {
  const rows = parseCsv(text);
  if (rows.length === 0) {
    throw new Error("Work log CSV is empty.");
  }

  const headers = rows[0].map((header) => header.trim());
  const seen = new Set();
  for (const header of headers) {
    if (header === "") {
      throw new Error("Work log CSV has an empty column name.");
    }
    if (seen.has(header)) {
      throw new Error(`Work log CSV repeats the column "${header}".`);
    }
    seen.add(header);
  }

  return rows.slice(1).map((cells, index) => {
    const record = { _line: index + 2 };
    headers.forEach((header, column) => {
      record[header] = (cells[column] ?? "").trim();
    });
    return record;
  });
}

export function csvEscape(value) {
  const text = value == null ? "" : String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

export function toCsv(headers, records) {
  const lines = [headers.map(csvEscape).join(",")];
  for (const record of records) {
    lines.push(headers.map((header) => csvEscape(record[header] ?? "")).join(","));
  }
  return `${lines.join("\n")}\n`;
}
