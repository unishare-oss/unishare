-- CreateEnum
CREATE TYPE "SiteNoticeKind" AS ENUM ('MAINTENANCE', 'ANNOUNCEMENT');

-- CreateTable
CREATE TABLE "site_notice" (
    "id" TEXT NOT NULL,
    "kind" "SiteNoticeKind" NOT NULL,
    "message" TEXT NOT NULL,
    "linkUrl" TEXT,
    "linkLabel" TEXT,
    "universityId" TEXT,
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "site_notice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "site_notice_startsAt_endsAt_idx" ON "site_notice"("startsAt", "endsAt");

-- CreateIndex
CREATE INDEX "site_notice_universityId_idx" ON "site_notice"("universityId");

-- AddForeignKey
ALTER TABLE "site_notice" ADD CONSTRAINT "site_notice_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "university"("id") ON DELETE CASCADE ON UPDATE CASCADE;

