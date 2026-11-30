-- CreateEnum
CREATE TYPE "LinkCopyStatus" AS ENUM ('QUEUED', 'COPIED', 'FAILED');

-- CreateEnum
CREATE TYPE "LinkCopyReason" AS ENUM ('blocked', 'unreachable', 'redirects', 'too_large', 'timeout', 'wrong_type', 'not_a_file', 'needs_sign_in', 'couldnt_export', 'daily_limit');

-- AlterTable
ALTER TABLE "file" ADD COLUMN     "copiedAt" TIMESTAMP(3),
ADD COLUMN     "copiedFromUrl" TEXT;

-- CreateTable
CREATE TABLE "link_copy" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "status" "LinkCopyStatus" NOT NULL DEFAULT 'QUEUED',
    "reason" "LinkCopyReason",
    "bytes" INTEGER,
    "fileId" TEXT,
    "startedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "link_copy_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "link_copy_requestedById_createdAt_idx" ON "link_copy"("requestedById", "createdAt");

-- CreateIndex
CREATE INDEX "file_copiedFromUrl_copiedAt_idx" ON "file"("copiedFromUrl", "copiedAt");

-- AddForeignKey
ALTER TABLE "link_copy" ADD CONSTRAINT "link_copy_postId_fkey" FOREIGN KEY ("postId") REFERENCES "post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "link_copy" ADD CONSTRAINT "link_copy_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "link_copy" ADD CONSTRAINT "link_copy_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "file"("id") ON DELETE SET NULL ON UPDATE CASCADE;
