"""
Structured ENADE PDF Exam Extractor.

Extracts objective questions and alternatives (A-E) from an ENADE exam PDF
using PyMuPDF (primary) and outputs JSON to stdout for backend ingestion.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

QUESTION_HEADER_RE = re.compile(
    r"(?im)^(?:QUEST[ÃA]O)\s+0*(\d{1,3})\b"
)
ALTERNATIVE_LINE_RE = re.compile(
    r"(?m)^\s*(?:\(([A-E])\)|([A-E])[)\.\-])\s+(.+)$"
)
LETTERS = ("A", "B", "C", "D", "E")


def extract_full_text(pdf_path: Path) -> tuple[str, int]:
    """Reads all pages of the PDF using PyMuPDF."""
    try:
        import pymupdf
    except ImportError as err:
        raise RuntimeError(
            "PyMuPDF não instalado no ambiente Python. Execute: pip install -r requirements.txt"
        ) from err

    doc = pymupdf.open(pdf_path)
    total_pages = len(doc)
    pages_text = [page.get_text("text") for page in doc]
    doc.close()
    return "\n".join(pages_text), total_pages


def split_statement_and_prompt(raw_body: str) -> tuple[str, str]:
    """Separates context text from the final question prompt when possible."""
    cleaned = re.sub(r"\n{3,}", "\n\n", raw_body).strip()
    if not cleaned:
        return "", ""

    paragraphs = [part.strip() for part in cleaned.split("\n\n") if part.strip()]
    if len(paragraphs) >= 2:
        return "\n\n".join(paragraphs[:-1]), paragraphs[-1]

    lines = [line.strip() for line in cleaned.splitlines() if line.strip()]
    if len(lines) >= 2:
        return " ".join(lines[:-1]), lines[-1]

    return cleaned, cleaned


def parse_alternatives(block: str) -> tuple[str, list[dict[str, str]]]:
    """Extracts statement body and A-E alternatives from a question block."""
    matches = list(ALTERNATIVE_LINE_RE.finditer(block))
    if not matches:
        return block.strip(), [{"letter": letter, "text": ""} for letter in LETTERS]

    statement_raw = block[: matches[0].start()].strip()
    parsed: dict[str, str] = {}

    for idx, match in enumerate(matches):
        letter = (match.group(1) or match.group(2) or "").upper()
        end_pos = matches[idx + 1].start() if idx + 1 < len(matches) else len(block)
        content_start = match.start(3)
        alt_text = re.sub(r"\s+", " ", block[content_start:end_pos]).strip()
        if letter in LETTERS and letter not in parsed:
            parsed[letter] = alt_text

    alternatives = [{"letter": letter, "text": parsed.get(letter, "")} for letter in LETTERS]
    return statement_raw, alternatives


def extract_questions_from_text(full_text: str, default_area: str) -> list[dict[str, Any]]:
    """Parses ENADE question sections from extracted PDF text."""
    headers = list(QUESTION_HEADER_RE.finditer(full_text))
    questions: list[dict[str, Any]] = []

    for idx, header in enumerate(headers):
        number = int(header.group(1))
        body_start = header.end()
        body_end = headers[idx + 1].start() if idx + 1 < len(headers) else len(full_text)
        block = full_text[body_start:body_end].strip()

        statement_raw, alternatives = parse_alternatives(block)
        context_text, prompt = split_statement_and_prompt(statement_raw)

        questions.append(
            {
                "number": number,
                "area": default_area,
                "difficulty": "medium",
                "contextText": context_text or f"Questão {number} importada do PDF.",
                "supportText": None,
                "prompt": prompt or f"Leia a questão {number} e selecione a alternativa correta.",
                "correctLetter": None,
                "explanation": "",
                "alternatives": alternatives,
            }
        )

    return questions


def main() -> int:
    parser = argparse.ArgumentParser(description="Extract structured ENADE questions from PDF.")
    parser.add_argument("pdf_path", help="Path to PDF file.")
    parser.add_argument("--area", default="Conhecimentos Gerais / Computação", help="Default area label.")
    args = parser.parse_args()

    target = Path(args.pdf_path).resolve()
    if not target.exists():
        print(json.dumps({"error": f"Arquivo PDF não encontrado: {target}"}), file=sys.stderr)
        return 1

    try:
        full_text, total_pages = extract_full_text(target)
        questions = extract_questions_from_text(full_text, args.area)
        warnings: list[str] = []
        if not questions:
            warnings.append(
                "Nenhuma questão no padrão 'QUESTÃO XX' foi identificada automaticamente no PDF."
            )

        print(
            json.dumps(
                {
                    "totalPages": total_pages,
                    "questions": questions,
                    "warnings": warnings,
                },
                ensure_ascii=False,
            )
        )
        return 0
    except Exception as exc:
        print(json.dumps({"error": str(exc)}), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
