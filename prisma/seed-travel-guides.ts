/* eslint-disable no-console */
import { PrismaClient } from "@prisma/client";

import { seedTravelGuideContent } from "./travel-guides-seed";

const prisma = new PrismaClient();

seedTravelGuideContent(prisma)
  .then(() => console.log("Travel guide categories and articles are ready."))
  .catch((error) => {
    console.error("Travel guide seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
