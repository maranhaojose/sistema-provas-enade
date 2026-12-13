import type {
  AlternativeLetter,
  AreaCategory,
  Difficulty,
  ExamMeta,
  Question,
  StudyArea,
  StudyStatus,
} from "../types/question";
import type { StudentStudySummary } from "./attempt.service";
import { apiRequest } from "./auth.service";

const VALID_LETTERS: readonly AlternativeLetter[] = ["A", "B", "C", "D", "E"];

export interface AcademicAreaRecord {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly description: string | null;
  readonly isActive: boolean;
  readonly course?: {
    readonly id: string;
    readonly code: string;
    readonly name: string;
  } | null;
}

interface RawApiAlternative {
  readonly id?: string;
  readonly letter: string;
  readonly text: string;
}

interface RawApiQuestion {
  readonly id: string;
  readonly number?: number;
  readonly area: string;
  readonly areaSlug?: string | null;
  readonly difficulty?: string;
  readonly contextText: string;
  readonly supportText?: string | null;
  readonly prompt: string;
  readonly correctLetter?: string | null;
  readonly explanation?: string;
  readonly status?: string;
  readonly deletedAt?: string | null;
  readonly createdAt?: string;
  readonly exam?: {
    readonly id: string;
    readonly title: string;
    readonly year: number;
    readonly course: string;
  } | null;
  readonly alternatives?: readonly RawApiAlternative[];
}

interface QuestionsPageResponse {
  readonly data: readonly RawApiQuestion[];
  readonly pagination?: {
    readonly total: number;
    readonly limit: number;
    readonly offset: number;
    readonly hasMore: boolean;
  };
}

export interface CatalogViewData {
  readonly questions: readonly Question[];
  readonly studyAreas: readonly StudyArea[];
  readonly availableYears: readonly number[];
  readonly yearQuestionsCount: Readonly<Record<number, number>>;
  readonly examMeta: ExamMeta;
}

export function slugifyArea(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function mapDifficulty(raw?: string): Difficulty {
  const normalized = raw?.trim().toLowerCase();
  if (normalized === "easy" || normalized === "facil" || normalized === "fácil") {
    return "Fácil";
  }
  if (normalized === "hard" || normalized === "dificil" || normalized === "difícil") {
    return "Difícil";
  }
  return "Média";
}

function inferCategory(slug: string, areaName: string): Exclude<AreaCategory, "Todas as Áreas"> {
  const text = `${slug} ${areaName}`.toLowerCase();
  if (
    text.includes("rede") ||
    text.includes("sistema-operacional") ||
    text.includes("sistemas-operacionais") ||
    text.includes("arquitetura") ||
    text.includes("seguranca") ||
    text.includes("segurança") ||
    text.includes("infra")
  ) {
    return "Infraestrutura";
  }
  if (
    text.includes("engenharia") ||
    text.includes("banco") ||
    text.includes("web") ||
    text.includes("programacao") ||
    text.includes("programação") ||
    text.includes("software")
  ) {
    return "Desenvolvimento";
  }
  if (
    text.includes("matematica") ||
    text.includes("matemática") ||
    text.includes("logica") ||
    text.includes("lógica") ||
    text.includes("teoria") ||
    text.includes("inteligencia") ||
    text.includes("inteligência") ||
    text.includes("compilador")
  ) {
    return "Matemática e Teoria";
  }
  return "Fundamentos";
}

function inferIcon(slug: string, areaName: string): StudyArea["iconName"] {
  const text = `${slug} ${areaName}`.toLowerCase();
  if (text.includes("banco") || text.includes("dado")) return "Database";
  if (text.includes("rede") || text.includes("seguranca") || text.includes("segurança")) {
    return "Network";
  }
  if (text.includes("operacional") || text.includes("linux") || text.includes("shell")) {
    return "Terminal";
  }
  if (text.includes("arquitetura") || text.includes("hardware") || text.includes("organiza")) {
    return "Cpu";
  }
  if (
    text.includes("inteligencia") ||
    text.includes("inteligência") ||
    text.includes("teoria") ||
    text.includes("matematica") ||
    text.includes("matemática")
  ) {
    return "BrainCircuit";
  }
  if (text.includes("algoritmo") || text.includes("estrutura") || text.includes("grafo")) {
    return "GitFork";
  }
  if (text.includes("engenharia") || text.includes("software") || text.includes("program")) {
    return "Code2";
  }
  return "Layers";
}

function normalizeQuestion(raw: RawApiQuestion): Question | null {
  const alternatives = (raw.alternatives ?? [])
    .map((alt) => ({
      letter: alt.letter.trim().toUpperCase() as AlternativeLetter,
      text: alt.text,
    }))
    .filter((alt) => VALID_LETTERS.includes(alt.letter))
    .sort((a, b) => a.letter.localeCompare(b.letter));

  if (alternatives.length === 0) {
    return null;
  }

  const areaName = raw.area.trim() || "Geral";
  const areaSlug = raw.areaSlug?.trim() || slugifyArea(areaName) || "geral";
  const correctLetter = raw.correctLetter?.trim().toUpperCase();
  const matchedCorrectIndex = correctLetter
    ? alternatives.findIndex((alt) => alt.letter === correctLetter)
    : -1;
  const createdYear = raw.createdAt ? new Date(raw.createdAt).getUTCFullYear() : undefined;
  const year = raw.exam?.year ?? (createdYear && !Number.isNaN(createdYear) ? createdYear : new Date().getFullYear());

  const statementParagraphs = raw.contextText
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);

  return {
    id: raw.id,
    editorialStatus: "PUBLISHED",
    deletedAt: raw.deletedAt ?? null,
    areaSlug,
    category: inferCategory(areaSlug, areaName),
    year,
    subject: areaName,
    courseArea: raw.exam?.course?.trim() || "Sistemas de Computação",
    difficulty: mapDifficulty(raw.difficulty),
    statement: statementParagraphs.length > 0 ? statementParagraphs : [raw.contextText],
    ...(raw.supportText?.trim()
      ? {
          supportBlock: {
            title: "Texto de apoio",
            content: raw.supportText.trim(),
          },
        }
      : {}),
    command: raw.prompt,
    alternatives,
    correctIndex: matchedCorrectIndex >= 0 ? matchedCorrectIndex : 0,
    explanation: raw.explanation?.trim() || "Sem comentário cadastrado para esta questão.",
  };
}

export const catalogService = {
  async fetchPublicQuestions(): Promise<Question[]> {
    const pageSize = 500;
    const collected: Question[] = [];
    let offset = 0;

    while (true) {
      const response = await apiRequest<QuestionsPageResponse>(
        `/questions?limit=${pageSize}&offset=${offset}`,
      );
      const batch = Array.isArray(response.data) ? response.data : [];
      for (const item of batch) {
        const normalized = normalizeQuestion(item);
        if (normalized) {
          collected.push(normalized);
        }
      }

      if (!response.pagination?.hasMore || batch.length === 0) {
        break;
      }
      offset += batch.length;
    }

    return collected;
  },

  async fetchAcademicAreas(): Promise<AcademicAreaRecord[]> {
    const response = await apiRequest<{ data?: readonly AcademicAreaRecord[] }>("/academic/areas");
    return Array.isArray(response.data) ? [...response.data] : [];
  },
};

export function buildCatalogView(
  questions: readonly Question[],
  academicAreas: readonly AcademicAreaRecord[],
  summary: StudentStudySummary,
): CatalogViewData {
  const yearCounts: Record<number, number> = {};
  const questionsByAreaSlug = new Map<string, Question[]>();

  for (const question of questions) {
    yearCounts[question.year] = (yearCounts[question.year] ?? 0) + 1;
    const slug = question.areaSlug || slugifyArea(question.subject) || "geral";
    const list = questionsByAreaSlug.get(slug) ?? [];
    list.push(question);
    questionsByAreaSlug.set(slug, list);
  }

  const availableYears = Object.keys(yearCounts)
    .map(Number)
    .sort((a, b) => b - a);

  const progressBySlug = new Map(summary.byArea.map((item) => [item.areaSlug, item]));

  const areaDescriptors = new Map<
    string,
    { id: string; slug: string; name: string; description: string }
  >();

  for (const area of academicAreas) {
    areaDescriptors.set(area.slug, {
      id: area.id,
      slug: area.slug,
      name: area.name,
      description:
        area.description?.trim() ||
        `Questões oficiais e simulados de ${area.name} cadastrados na plataforma.`,
    });
  }

  for (const [slug, areaQuestions] of questionsByAreaSlug.entries()) {
    if (!areaDescriptors.has(slug)) {
      const title = areaQuestions[0]?.subject || slug;
      areaDescriptors.set(slug, {
        id: `area-${slug}`,
        slug,
        name: title,
        description: `Questões de ${title} disponíveis no banco oficial da plataforma.`,
      });
    }
  }

  const studyAreas: StudyArea[] = Array.from(areaDescriptors.values())
    .map((descriptor) => {
      const areaQuestions = questionsByAreaSlug.get(descriptor.slug) ?? [];
      const areaProgress = progressBySlug.get(descriptor.slug);
      const answeredQuestions = Math.min(
        areaQuestions.length,
        areaProgress?.answeredQuestions ?? 0,
      );
      const accuracyPercent = areaProgress?.accuracyPercent ?? 0;
      const years = Array.from(new Set(areaQuestions.map((q) => q.year))).sort((a, b) => b - a);
      const status: StudyStatus = answeredQuestions > 0 ? "Em andamento" : "Não iniciado";

      return {
        id: descriptor.id,
        slug: descriptor.slug,
        title: descriptor.name,
        category: inferCategory(descriptor.slug, descriptor.name),
        description: descriptor.description,
        subtopics: areaQuestions.length > 0 ? [descriptor.name] : [],
        totalQuestions: areaQuestions.length,
        answeredQuestions,
        accuracyPercent,
        defaultDifficulty: "Média" as Difficulty,
        years,
        status,
        iconName: inferIcon(descriptor.slug, descriptor.name),
      };
    })
    .sort((a, b) => b.totalQuestions - a.totalQuestions || a.title.localeCompare(b.title));

  const latestYear = availableYears[0] ?? new Date().getFullYear();

  return {
    questions,
    studyAreas,
    availableYears,
    yearQuestionsCount: yearCounts,
    examMeta: {
      title: "Simulado ENADE",
      course: questions[0]?.courseArea ?? "Sistemas de Computação",
      year: latestYear,
      totalQuestions: questions.length,
      durationMinutes: 120,
    },
  };
}
