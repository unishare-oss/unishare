-- CreateTable
CREATE TABLE "assistant_surface" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "messages" JSONB NOT NULL,
    "answers" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assistant_surface_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "assistant_surface_conversationId_createdAt_idx" ON "assistant_surface"("conversationId", "createdAt");

-- AddForeignKey
ALTER TABLE "assistant_surface" ADD CONSTRAINT "assistant_surface_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "assistant_conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
