import { PrismaClient } from "@prisma/client";

import { seedDestinationCatalog } from "./destination-catalog";

const prisma = new PrismaClient();

seedDestinationCatalog(prisma)
  .then(() => console.log("Destination catalog seeded."))
  .catch((error: unknown) => {
    console.error("Destination catalog seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
