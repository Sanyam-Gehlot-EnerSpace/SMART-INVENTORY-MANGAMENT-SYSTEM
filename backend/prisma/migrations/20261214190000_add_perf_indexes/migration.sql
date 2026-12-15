-- CreateIndex
CREATE INDEX "idempotency_keys_created_at_idx" ON "idempotency_keys"("created_at");

-- CreateIndex
CREATE INDEX "items_archived_sku_idx" ON "items"("archived", "sku");

-- CreateIndex
CREATE INDEX "items_category_id_archived_idx" ON "items"("category_id", "archived");

-- CreateIndex
CREATE INDEX "refresh_tokens_expires_at_idx" ON "refresh_tokens"("expires_at");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_revoked_at_idx" ON "refresh_tokens"("user_id", "revoked_at");

-- CreateIndex
CREATE INDEX "requests_location_id_status_created_at_idx" ON "requests"("location_id", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "requests_created_at_idx" ON "requests"("created_at" DESC);

-- CreateIndex
CREATE INDEX "stock_balances_location_id_item_id_idx" ON "stock_balances"("location_id", "item_id");

-- CreateIndex
CREATE INDEX "stock_balances_item_id_idx" ON "stock_balances"("item_id");

-- CreateIndex
CREATE INDEX "stock_movements_created_at_idx" ON "stock_movements"("created_at" DESC);

-- CreateIndex
CREATE INDEX "stock_movements_location_id_created_at_idx" ON "stock_movements"("location_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "stock_movements_type_created_at_idx" ON "stock_movements"("type", "created_at" DESC);

-- CreateIndex
CREATE INDEX "transfers_to_location_id_status_idx" ON "transfers"("to_location_id", "status");

-- CreateIndex
CREATE INDEX "transfers_created_at_idx" ON "transfers"("created_at" DESC);

