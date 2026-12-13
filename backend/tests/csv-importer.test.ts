import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { parseQuestionsCsv } from "../src/services/csv-importer.js";

test("parseQuestionsCsv importa CSV com vírgula, aspas escapadas e quebras de linha \\n", () => {
  const sample = [
    "exam_title,year,course,number,area,area_slug,difficulty,context_text,support_text,prompt,alt_a,alt_b,alt_c,alt_d,alt_e,correct_letter,explanation",
    '"ENADE 2021",2021,"TADS",1,"Engenharia de Software","engenharia-de-software","easy","Linha 1\\nLinha 2","Método ""Finalizar""\\nItem 2","Comando da questão?","Alt A","Alt B","Alt C","Alt D","Alt E","C","Comentário"',
  ].join("\n");

  const { rows, errors } = parseQuestionsCsv(sample);
  assert.equal(errors.length, 0);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].examTitle, "ENADE 2021");
  assert.equal(rows[0].year, 2021);
  assert.equal(rows[0].number, 1);
  assert.equal(rows[0].contextText, "Linha 1\nLinha 2");
  assert.equal(rows[0].supportText, 'Método "Finalizar"\nItem 2');
  assert.equal(rows[0].correctLetter, "C");
  assert.equal(rows[0].alternatives.length, 5);
});

test("parseQuestionsCsv suporta separador ponto-e-vírgula (Excel PT-BR)", () => {
  const sample = [
    "exam_title;year;course;number;area;context_text;prompt;alt_a;alt_b;alt_c;alt_d;alt_e;correct_letter",
    "ENADE 2023;2023;Sistemas;5;Banco de Dados;Contexto;Pergunta?;A;B;C;D;E;B",
  ].join("\r\n");

  const { rows, errors } = parseQuestionsCsv(sample);
  assert.equal(errors.length, 0);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].areaSlug, "banco-de-dados");
  assert.equal(rows[0].difficulty, "medium");
  assert.equal(rows[0].correctLetter, "B");
});

test("parseQuestionsCsv valida enade_2021_tads_especificas.csv quando presente na raiz", () => {
  const csvPath = path.resolve(process.cwd(), "..", "enade_2021_tads_especificas.csv");
  const altPath = path.resolve(process.cwd(), "enade_2021_tads_especificas.csv");
  const targetPath = existsSync(csvPath) ? csvPath : altPath;
  if (!existsSync(targetPath)) {
    return;
  }

  const raw = readFileSync(targetPath, "utf-8");
  const { rows, errors } = parseQuestionsCsv(raw);
  assert.equal(errors.length, 0);
  assert.equal(rows.length, 20);
  assert.ok(rows.every((r) => r.alternatives.length === 5));
  assert.ok(rows.every((r) => Boolean(r.correctLetter)));
  const q11 = rows.find((r) => r.number === 11);
  assert.ok(q11?.supportText?.includes("\n"));
  const q24 = rows.find((r) => r.number === 24);
  assert.ok(q24?.supportText?.includes('"Finalizar Pedido"'));
});
