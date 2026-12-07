-- Products chosen in the admin panel to appear in the storefront's Featured Products section
ALTER TABLE "Product" ADD COLUMN "isFeatured" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "Product_organizationId_isFeatured_idx" ON "Product"("organizationId", "isFeatured");
