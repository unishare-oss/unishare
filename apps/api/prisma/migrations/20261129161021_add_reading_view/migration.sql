-- CreateEnum
CREATE TYPE "ReadingStatus" AS ENUM ('NOT_BUILT', 'READY', 'SCANNED', 'TOO_LONG', 'FAILED');

-- AlterTable
ALTER TABLE "file" ADD COLUMN     "readingDoc" JSONB,
ADD COLUMN     "readingStatus" "ReadingStatus" NOT NULL DEFAULT 'NOT_BUILT',
ADD COLUMN     "readingVersion" INTEGER;
