import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface ExtractedAlternative {
  readonly letter: "A" | "B" | "C" | "D" | "E";
  readonly text: string;
}

export interface ExtractedQuestion {
  readonly number: number;
  readonly area: string;
  readonly difficulty: "easy" | "medium" | "hard";
  readonly contextText: string;
  readonly supportText: string | null;
  readonly prompt: string;
  readonly correctLetter: "A" | "B" | "C" | "D" | "E" | null;
  readonly explanation: string;
  readonly alternatives: readonly ExtractedAlternative[];
}

export interface PdfExtractionResult {
  readonly totalPages: number;
  readonly questions: readonly ExtractedQuestion[];
  readonly warnings: readonly string[];
}

const LETTERS: readonly ("A" | "B" | "C" | "D" | "E")[] = ["A", "B", "C", "D", "E"];
const QUESTION_HEADER_RE = /(?:^|\n)\s*(?:QUEST[ÃA]O)\s+0*(\d{1,3})\b[^\n]*/gi;
const ALTERNATIVE_LINE_RE = /(?:^|\n)\s*(?:\(([A-E])\)|([A-E])[).\-])\s+(.+)/g;
const SECTION_FORMAO_GERAL_RE = /\bFORMA[ÇC][ÃA]O\s+GERAL\b/i;
const SECTION_ESPECIFICO_RE = /\bCOMPONENTE\s+ESPEC[ÍI]FICO\b/i;
const SUPPORT_TEXT_RE =
  /(?:^|\n)\s*((?:TEXTO\s+(?:I|II|III|IV|DE\s+APOIO)|Fonte:|Dispon[íi]vel\s+em:)[\s\S]*?)(?=\n\s*\n|$)/i;
const ANSWER_KEY_LINE_RE =
  /(?:QUEST[ÃA]O\s+)?0*(\d{1,3})\s*(?:[:.\-)\s]+)\s*([A-E])\b/gi;

export type ExtractedAnswerKeyMap = ReadonlyMap<number, "A" | "B" | "C" | "D" | "E">;

/**
 * Extrai pares (número da questão -> letra do gabarito) a partir de texto livre ou seção GABARITO.
 */
export function extractAnswerKeyFromText(text: string): Map<number, "A" | "B" | "C" | "D" | "E"> {
  const result = new Map<number, "A" | "B" | "C" | "D" | "E">();
  const gabaritoIndex = text.search(/\bGABARITO(?:\s+OFICIAL)?\b/i);
  const target = gabaritoIndex >= 0 ? text.slice(gabaritoIndex) : text;

  for (const match of target.matchAll(ANSWER_KEY_LINE_RE)) {
    const qNumber = Number(match[1]);
    const letter = match[2].toUpperCase() as "A" | "B" | "C" | "D" | "E";
    if (qNumber >= 1 && qNumber <= 300 && LETTERS.includes(letter) && !result.has(qNumber)) {
      result.set(qNumber, letter);
    }
  }

  return result;
}

function splitStatementAndPrompt(rawBody: string): {
  readonly contextText: string;
  readonly supportText: string | null;
  readonly prompt: string;
} {
  const cleaned = rawBody.replace(/\n{3,}/g, "\n\n").trim();
  if (!cleaned) {
    return { contextText: "", supportText: null, prompt: "" };
  }

  let supportText: string | null = null;
  let bodyWithoutSupport = cleaned;
  const supportMatch = cleaned.match(SUPPORT_TEXT_RE);
  if (supportMatch && supportMatch[1]) {
    supportText = supportMatch[1].trim();
    const candidate = cleaned.replace(supportMatch[1], "").replace(/\n{3,}/g, "\n\n").trim();
    if (candidate.length > 0) {
      bodyWithoutSupport = candidate;
    }
  }

  const paragraphs = bodyWithoutSupport
    .split("\n\n")
    .map((part) => part.trim())
    .filter(Boolean);
  if (paragraphs.length >= 2) {
    return {
      contextText: paragraphs.slice(0, -1).join("\n\n"),
      supportText,
      prompt: paragraphs[paragraphs.length - 1],
    };
  }

  const lines = bodyWithoutSupport
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length >= 2) {
    return {
      contextText: lines.slice(0, -1).join(" "),
      supportText,
      prompt: lines[lines.length - 1],
    };
  }

  return { contextText: bodyWithoutSupport, supportText, prompt: bodyWithoutSupport };
}

function parseAlternatives(block: string): {
  readonly statementRaw: string;
  readonly alternatives: ExtractedAlternative[];
} {
  const matches = Array.from(block.matchAll(ALTERNATIVE_LINE_RE));
  if (matches.length === 0) {
    return {
      statementRaw: block.trim(),
      alternatives: LETTERS.map((letter) => ({ letter, text: "" })),
    };
  }

  const firstIndex = matches[0].index ?? 0;
  const statementRaw = block.slice(0, firstIndex).trim();
  const parsed = new Map<string, string>();

  for (let i = 0; i < matches.length; i += 1) {
    const match = matches[i];
    const letter = (match[1] ?? match[2] ?? "").toUpperCase();
    const matchStart = match.index ?? 0;
    const nextStart = i + 1 < matches.length ? (matches[i + 1].index ?? block.length) : block.length;
    const rawSlice = block.slice(matchStart, nextStart);
    const cleanedText = rawSlice
      .replace(/^\s*(?:\([A-E]\)|[A-E][).\-])\s+/i, "")
      .replace(/\s+/g, " ")
      .trim();

    if (LETTERS.includes(letter as (typeof LETTERS)[number]) && !parsed.has(letter)) {
      parsed.set(letter, cleanedText);
    }
  }

  return {
    statementRaw,
    alternatives: LETTERS.map((letter) => ({
      letter,
      text: parsed.get(letter) ?? "",
    })),
  };
}

export function extractQuestionsFromText(
  fullText: string,
  defaultArea: string,
): ExtractedQuestion[] {
  const headers = Array.from(fullText.matchAll(QUESTION_HEADER_RE));
  const questions: ExtractedQuestion[] = [];
  const gabaritoIndex = fullText.search(/\bGABARITO(?:\s+OFICIAL)?\b/i);
  const inlineAnswerKey = gabaritoIndex >= 0 ? extractAnswerKeyFromText(fullText) : null;

  for (let i = 0; i < headers.length; i += 1) {
    const header = headers[i];
    const headerIndex = header.index ?? 0;
    const number = Number(header[1]);
    const bodyStart = headerIndex + header[0].length;
    const rawBodyEnd =
      i + 1 < headers.length ? (headers[i + 1].index ?? fullText.length) : fullText.length;
    const bodyEnd =
      gabaritoIndex >= 0 && gabaritoIndex > bodyStart && gabaritoIndex < rawBodyEnd
        ? gabaritoIndex
        : rawBodyEnd;
    const block = fullText.slice(bodyStart, bodyEnd).trim();

    // Detecta se a questão pertence à seção Formação Geral ou Componente Específico
    const precedingText = fullText.slice(0, headerIndex);
    const lastGeral = precedingText.search(new RegExp(SECTION_FORMAO_GERAL_RE.source, "gi"));
    const lastEspecifico = precedingText.search(new RegExp(SECTION_ESPECIFICO_RE.source, "gi"));
    const area =
      lastGeral > lastEspecifico && lastGeral >= 0 ? "Formação Geral" : defaultArea;

    const { statementRaw, alternatives } = parseAlternatives(block);
    const { contextText, supportText, prompt } = splitStatementAndPrompt(statementRaw);

    questions.push({
      number,
      area,
      difficulty: "medium",
      contextText: contextText || `Questão ${number} importada do PDF.`,
      supportText,
      prompt: prompt || `Leia a questão ${number} e selecione a alternativa correta.`,
      correctLetter: inlineAnswerKey?.get(number) ?? null,
      explanation: "",
      alternatives,
    });
  }

  return questions;
}

export async function extractAnswerKeyFromPdfBuffer(
  pdfBuffer: Buffer,
): Promise<Map<number, "A" | "B" | "C" | "D" | "E">> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(pdfBuffer));
  const { text } = await extractText(pdf, { mergePages: true });
  const normalizedText = Array.isArray(text) ? text.join("\n") : String(text ?? "");
  return extractAnswerKeyFromText(normalizedText);
}

async function extractWithNodeFallback(
  pdfBuffer: Buffer,
  defaultArea: string,
): Promise<PdfExtractionResult> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(pdfBuffer));
  const { totalPages, text } = await extractText(pdf, { mergePages: true });
  const normalizedText = Array.isArray(text) ? text.join("\n") : String(text ?? "");
  const questions = extractQuestionsFromText(normalizedText, defaultArea);
  const warnings: string[] = [];

  if (questions.length === 0) {
    warnings.push(
      "Nenhuma questão no padrão 'QUESTÃO XX' foi identificada automaticamente no PDF.",
    );
  }

  return {
    totalPages: typeof totalPages === "number" ? totalPages : 0,
    questions,
    warnings,
  };
}

function resolveParserPaths(): {
  readonly scriptPath: string;
  readonly pythonCandidates: readonly string[];
} {
  const candidatesRoot = [
    path.resolve(process.cwd(), "..", "pdf-parser"),
    path.resolve(process.cwd(), "pdf-parser"),
  ];

  const parserDir =
    candidatesRoot.find((dir) => existsSync(path.join(dir, "extract_exam.py"))) ??
    candidatesRoot[0];

  const venvCandidates = [
    path.join(parserDir, ".venv", "Scripts", "python.exe"),
    path.join(parserDir, ".venv", "bin", "python"),
    "python3",
    "python",
  ];

  return {
    scriptPath: path.join(parserDir, "extract_exam.py"),
    pythonCandidates: venvCandidates.filter(
      (candidate) => !candidate.includes(path.sep) || existsSync(candidate),
    ),
  };
}

export function isValidPdfBuffer(buffer: Buffer): boolean {
  return buffer.length >= 5 && buffer.subarray(0, 5).toString("latin1") === "%PDF-";
}

export async function extractQuestionsFromPdfBuffer(
  pdfBuffer: Buffer,
  defaultArea: string,
): Promise<PdfExtractionResult> {
  const { scriptPath, pythonCandidates } = resolveParserPaths();
  if (existsSync(scriptPath)) {
    const tempDir = await mkdtemp(path.join(tmpdir(), "simula-enade-pdf-"));
    const tempPdfPath = path.join(tempDir, "exam.pdf");

    try {
      await writeFile(tempPdfPath, pdfBuffer);

      for (const pythonBin of pythonCandidates) {
        try {
          const { stdout } = await execFileAsync(
            pythonBin,
            [scriptPath, tempPdfPath, "--area", defaultArea],
            { timeout: 30_000, maxBuffer: 10 * 1024 * 1024 },
          );
          const parsed = JSON.parse(stdout) as Partial<PdfExtractionResult>;
          return {
            totalPages: typeof parsed.totalPages === "number" ? parsed.totalPages : 0,
            questions: Array.isArray(parsed.questions) ? parsed.questions : [],
            warnings: Array.isArray(parsed.warnings) ? parsed.warnings : [],
          };
        } catch {
          // Tenta próximo interpretador ou fallback em Node.js
        }
      }
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  }

  // Fallback puro em Node.js (utilizado em ambientes serverless como a Vercel)
  try {
    return await extractWithNodeFallback(pdfBuffer, defaultArea);
  } catch (err: unknown) {
    const detail = err instanceof Error ? err.message : "falha desconhecida";
    return {
      totalPages: 0,
      questions: [],
      warnings: [`Prova criada em rascunho sem extração automática (${detail}).`],
    };
  }
}
