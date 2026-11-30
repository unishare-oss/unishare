-- CreateIndex
CREATE INDEX "link_copy_postId_idx" ON "link_copy"("postId");

-- CreateIndex
CREATE UNIQUE INDEX "link_copy_postId_url_key" ON "link_copy"("postId", "url");
