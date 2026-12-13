import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ExamStatus, QuestionStatus } from "@prisma/client";
import { prisma } from "../src/lib/prisma.js";
import { parseQuestionsCsv } from "../src/services/csv-importer.js";

async function main() {
  const fileArg = process.argv[2];
  if (!fileArg) {
    console.error("Uso: npm run import:csv -- <caminho-do-arquivo.csv>");
    process.exit(1);
  }

  const resolvedPath = path.resolve(process.cwd(), fileArg);
  const content = await readFile(resolvedPath, "utf-8");
  const { rows, errors } = parseQuestionsCsv(content);

  if (errors.length > 0) {
    console.error("Erros encontrados no CSV:");
    for (const err of errors) {
      console.error(`  Linha ${err.lineNumber}: ${err.message}`);
    }
    process.exit(1);
  }

  const groupedByExam = new Map<string, typeof rows[number][]>();
  for (const row of rows) {
    const key = `${row.examTitle}::${row.year}::${row.course}`;
    const list = groupedByExam.get(key) ?? [];
    list.push(row);
    groupedByExam.set(key, list);
  }

  const uniqueAreas = new Map<string, string>();
  for (const row of rows) {
    if (!uniqueAreas.has(row.areaSlug)) {
      uniqueAreas.set(row.areaSlug, row.area);
    }
  }

  for (const [slug, name] of uniqueAreas.entries()) {
    await prisma.academicArea.upsert({
      where: { slug },
      create: { slug, name, isActive: true },
      update: { isActive: true },
    });
  }

  let examsCreated = 0;
  let questionsImported = 0;
  let questionsSkipped = 0;

  for (const examRows of groupedByExam.values()) {
    const sample = examRows[0];
    let exam = await prisma.exam.findFirst({
      where: {
        title: sample.examTitle,
        year: sample.year,
        course: sample.course,
        deletedAt: null,
      },
      include: {
        questions: {
          where: { deletedAt: null },
          select: { number: true },
        },
      },
    });

    if (!exam) {
      exam = await prisma.exam.create({
        data: {
          title: sample.examTitle,
          year: sample.year,
          course: sample.course,
          description: `Importada via CSV (${path.basename(resolvedPath)}).`,
          sourceFileName: path.basename(resolvedPath),
          status: ExamStatus.PUBLISHED,
          publishedAt: new Date(),
        },
        include: {
          questions: {
            where: { deletedAt: null },
            select: { number: true },
          },
        },
      });
      examsCreated += 1;
    }

    const existingNumbers = new Set(exam.questions.map((q) => q.number));
    for (const row of examRows) {
      if (existingNumbers.has(row.number)) {
        questionsSkipped += 1;
        continue;
      }

      await prisma.question.create({
        data: {
          examId: exam.id,
          number: row.number,
          area: row.area,
          areaSlug: row.areaSlug,
          difficulty: row.difficulty,
          contextText: row.contextText,
          supportText: row.supportText,
          prompt: row.prompt,
          correctLetter: row.correctLetter,
          explanation: row.explanation,
          status: QuestionStatus.APPROVED,
          alternatives: {
            create: row.alternatives.map((alt) => ({
              letter: alt.letter,
              text: alt.text,
            })),
          },
        },
      });
      existingNumbers.add(row.number);
      questionsImported += 1;
    }
  }

  console.log(
    `Importação concluída: ${examsCreated} prova(s) criada(s), ${questionsImported} questão(ões) importada(s), ${questionsSkipped} duplicada(s) ignorada(s), ${uniqueAreas.size} disciplina(s) sincronizada(s).`,
  );
}

main()
  .catch((err) => {
    console.error("Falha ao importar CSV:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
