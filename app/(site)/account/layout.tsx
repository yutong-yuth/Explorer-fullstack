import { redirect } from "next/navigation";

import { AccountHeader } from "@/components/account/account-header";
import { AccountNav } from "@/components/account/account-nav";
import { requireUser } from "@/lib/authz";
import { prisma } from "@/lib/db";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: { name: true, email: true, image: true, city: true, nationality: true, phone: true, dateOfBirth: true },
  });
  if (!account) redirect("/login");

  const displayName = account.name?.trim() || account.email;
  const location = [account.city, account.nationality].filter(Boolean).join(", ");
  // Same six fields as the completion card on the Overview page.
  const filled = [account.name, account.phone, account.nationality, account.city, account.dateOfBirth, account.image].filter(Boolean).length;
  const completion = Math.round((filled / 6) * 100);

  return (
    <div className="container pb-16 pt-24 md:pb-24 md:pt-28 print:max-w-none print:p-0">
      <AccountHeader
        name={displayName}
        email={account.email}
        image={account.image}
        location={location}
        completion={completion}
      />

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:mt-8 print:mt-0 print:block lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-10">
        <aside className="lg:sticky lg:top-24 lg:self-start print:hidden">
          <AccountNav />
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
