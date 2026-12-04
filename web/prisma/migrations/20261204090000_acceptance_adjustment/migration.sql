-- CreateTable
CREATE TABLE "acceptance_adjustments" (
    "id" SERIAL NOT NULL,
    "month" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "note" TEXT,

    CONSTRAINT "acceptance_adjustments_pkey" PRIMARY KEY ("id")
);
