-- CreateEnum
CREATE TYPE "ExamStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'VALIDATED', 'PUBLISHED', 'ARCHIVED');

-- AlterTable
ALTER TABLE "exams"
ADD COLUMN "status" "ExamStatus" NOT NULL DEFAULT 'DRAFT',
ADD COLUMN "sourceFileName" TEXT,
ADD COLUMN "publishedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "questions"
ALTER COLUMN "correctLetter" DROP NOT NULL,
ALTER COLUMN "explanation" SET DEFAULT '';

-- CreateIndex
CREATE INDEX "exams_status_idx" ON "exams"("status");
