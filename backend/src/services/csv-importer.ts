export type CsvAlternativeLetter = "A" | "B" | "C" | "D" | "E";
export type CsvDifficulty = "easy" | "medium" | "hard";

export interface ParsedCsvQuestionRow {
  readonly lineNumber: number;
  readonly examTitle: string;
  readonly year: number;
  readonly course: string;
  readonly number: number;
  readonly area: string;
  readonly areaSlug: string;
  readonly difficulty: CsvDifficulty;
  readonly contextText: string;
  readonly supportText: string | null;
  readonly prompt: string;
  readonly alternatives: ReadonlyArray<{
    readonly letter: CsvAlternativeLetter;
    readonly text: string;
  }>;
  readonly correctLetter: CsvAlternativeLetter | null;
  readonly explanation: string;
}

export interface CsvParseErrorItem {
  readonly lineNumber: number;
  readonly message: string;
}

export interface CsvParseResult {
  readonly rows: readonly ParsedCsvQuestionRow[];
  readonly errors: readonly CsvParseErrorItem[];
}

const REQUIRED_COLUMNS = [
  "exam_title",
  "year",
  "course",
  "number",
  "area",
  "context_text",
  "prompt",
  "alt_a",
  "alt_b",
  "alt_c",
  "alt_d",
  "alt_e",
] as const;

const VALID_LETTERS: readonly CsvAlternativeLetter[] = ["A", "B", "C", "D", "E"];

export function slugifyAreaName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function unescapeInlineLineBreaks(value: string): string {
  return value.replace(/\\r\\n/g, "\n").replace(/\\n/g, "\n").replace(/\\t/g, "  ").trim();
}

function detectDelimiter(headerLine: string): "," | ";" {
  let commaCount = 0;
  let semicolonCount = 0;
  let inQuotes = false;

  for (let i = 0; i < headerLine.length; i += 1) {
    const ch = headerLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ",") commaCount += 1;
      if (ch === ";") semicolonCount += 1;
    }
  }

  return semicolonCount > commaCount ? ";" : ",";
}

/**
 * Parser RFC 4180 que suporta campos entre aspas, aspas escapadas (`""`),
 * separadores `,` ou `;` e quebras de linha dentro de campos com aspas.
 */
function parseRawCsvRecords(content: string, delimiter: "," | ";"): {
  readonly records: Array<{ readonly lineNumber: number; readonly fields: string[] }>;
} {
  const records: Array<{ readonly lineNumber: number; readonly fields: string[] }> = [];
  let currentFields: string[] = [];
  let currentValue = "";
  let inQuotes = false;
  let lineNumber = 1;
  let recordStartLine = 1;

  for (let i = 0; i < content.length; i += 1) {
    const ch = content[i];
    const next = content[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentValue += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        if (ch === "\n") {
          lineNumber += 1;
        }
        currentValue += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      continue;
    }

    if (ch === delimiter) {
      currentFields.push(currentValue);
      currentValue = "";
      continue;
    }

    if (ch === "\r" && next === "\n") {
      currentFields.push(currentValue);
      records.push({ lineNumber: recordStartLine, fields: currentFields });
      currentFields = [];
      currentValue = "";
      i += 1;
      lineNumber += 1;
      recordStartLine = lineNumber;
      continue;
    }

    if (ch === "\n" || ch === "\r") {
      currentFields.push(currentValue);
      records.push({ lineNumber: recordStartLine, fields: currentFields });
      currentFields = [];
      currentValue = "";
      lineNumber += 1;
      recordStartLine = lineNumber;
      continue;
    }

    currentValue += ch;
  }

  if (currentValue.length > 0 || currentFields.length > 0) {
    currentFields.push(currentValue);
    records.push({ lineNumber: recordStartLine, fields: currentFields });
  }

  return { records };
}

function normalizeDifficulty(raw: string): CsvDifficulty {
  const normalized = raw.trim().toLowerCase();
  if (normalized === "easy" || normalized === "facil" || normalized === "fácil") {
    return "easy";
  }
  if (normalized === "hard" || normalized === "dificil" || normalized === "difícil") {
    return "hard";
  }
  return "medium";
}

function normalizeCorrectLetter(raw: string): CsvAlternativeLetter | null {
  const upper = raw.trim().toUpperCase();
  if (!upper) return null;
  if (VALID_LETTERS.includes(upper as CsvAlternativeLetter)) {
    return upper as CsvAlternativeLetter;
  }
  return null;
}

export function parseQuestionsCsv(rawContent: string): CsvParseResult {
  const sanitized = rawContent.replace(/^\uFEFF/, "");
  const firstLineEnd = sanitized.search(/\r?\n/);
  const firstLine = firstLineEnd >= 0 ? sanitized.slice(0, firstLineEnd) : sanitized;

  if (!firstLine.trim()) {
    return {
      rows: [],
      errors: [{ lineNumber: 1, message: "Arquivo CSV vazio." }],
    };
  }

  const delimiter = detectDelimiter(firstLine);
  const { records } = parseRawCsvRecords(sanitized, delimiter);
  const nonEmptyRecords = records.filter((rec) =>
    rec.fields.some((field) => field.trim().length > 0),
  );

  if (nonEmptyRecords.length < 2) {
    return {
      rows: [],
      errors: [
        {
          lineNumber: 1,
          message: "O CSV deve conter o cabeçalho e pelo menos uma linha de questão.",
        },
      ],
    };
  }

  const headerFields = nonEmptyRecords[0].fields.map((col) => col.trim().toLowerCase());
  const columnIndex = new Map<string, number>();
  headerFields.forEach((col, index) => {
    if (col) columnIndex.set(col, index);
  });

  const missingColumns = REQUIRED_COLUMNS.filter((col) => !columnIndex.has(col));
  if (missingColumns.length > 0) {
    return {
      rows: [],
      errors: [
        {
          lineNumber: 1,
          message: `Colunas obrigatórias ausentes no cabeçalho: ${missingColumns.join(", ")}.`,
        },
      ],
    };
  }

  const rows: ParsedCsvQuestionRow[] = [];
  const errors: CsvParseErrorItem[] = [];

  const getCell = (fields: string[], key: string): string => {
    const idx = columnIndex.get(key);
    if (idx === undefined) return "";
    return fields[idx] ?? "";
  };

  for (let i = 1; i < nonEmptyRecords.length; i += 1) {
    const { lineNumber, fields } = nonEmptyRecords[i];

    const examTitle = getCell(fields, "exam_title").trim();
    const yearRaw = getCell(fields, "year").trim();
    const course = getCell(fields, "course").trim();
    const numberRaw = getCell(fields, "number").trim();
    const area = getCell(fields, "area").trim();
    const areaSlugRaw = getCell(fields, "area_slug").trim();
    const difficultyRaw = getCell(fields, "difficulty").trim();
    const contextText = unescapeInlineLineBreaks(getCell(fields, "context_text"));
    const supportTextRaw = unescapeInlineLineBreaks(getCell(fields, "support_text"));
    const prompt = unescapeInlineLineBreaks(getCell(fields, "prompt"));
    const altA = unescapeInlineLineBreaks(getCell(fields, "alt_a"));
    const altB = unescapeInlineLineBreaks(getCell(fields, "alt_b"));
    const altC = unescapeInlineLineBreaks(getCell(fields, "alt_c"));
    const altD = unescapeInlineLineBreaks(getCell(fields, "alt_d"));
    const altE = unescapeInlineLineBreaks(getCell(fields, "alt_e"));
    const correctLetterRaw = getCell(fields, "correct_letter").trim();
    const explanation = unescapeInlineLineBreaks(getCell(fields, "explanation"));

    const year = Number(yearRaw);
    const number = Number(numberRaw);

    if (!examTitle) {
      errors.push({ lineNumber, message: "Coluna exam_title vazia." });
      continue;
    }
    if (!Number.isInteger(year) || year < 1990 || year > 2100) {
      errors.push({ lineNumber, message: `Ano inválido: "${yearRaw}".` });
      continue;
    }
    if (!course) {
      errors.push({ lineNumber, message: "Coluna course vazia." });
      continue;
    }
    if (!Number.isInteger(number) || number < 1) {
      errors.push({ lineNumber, message: `Número da questão inválido: "${numberRaw}".` });
      continue;
    }
    if (!area) {
      errors.push({ lineNumber, message: "Coluna area vazia." });
      continue;
    }
    if (!contextText) {
      errors.push({ lineNumber, message: "Coluna context_text vazia." });
      continue;
    }
    if (!prompt) {
      errors.push({ lineNumber, message: "Coluna prompt vazia." });
      continue;
    }

    const alternatives = [
      { letter: "A" as const, text: altA },
      { letter: "B" as const, text: altB },
      { letter: "C" as const, text: altC },
      { letter: "D" as const, text: altD },
      { letter: "E" as const, text: altE },
    ];

    const emptyAlt = alternatives.find((alt) => !alt.text);
    if (emptyAlt) {
      errors.push({
        lineNumber,
        message: `Alternativa ${emptyAlt.letter} vazia.`,
      });
      continue;
    }

    const correctLetter = normalizeCorrectLetter(correctLetterRaw);
    if (correctLetterRaw && !correctLetter) {
      errors.push({
        lineNumber,
        message: `Gabarito inválido ("${correctLetterRaw}"). Use A, B, C, D ou E.`,
      });
      continue;
    }

    const areaSlug = areaSlugRaw ? slugifyAreaName(areaSlugRaw) : slugifyAreaName(area) || "geral";

    rows.push({
      lineNumber,
      examTitle,
      year,
      course,
      number,
      area,
      areaSlug,
      difficulty: normalizeDifficulty(difficultyRaw),
      contextText,
      supportText: supportTextRaw || null,
      prompt,
      alternatives,
      correctLetter,
      explanation,
    });
  }

  return { rows, errors };
}
