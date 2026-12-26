import { format } from "date-fns";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { StaffIdCard } from "@/components/staff/staff-id-card";
import { prisma } from "@/lib/db";
import { getStaffAccess } from "@/lib/permissions";
import { staffCardQr, staffCardUrl, staffNumber } from "@/lib/staff-card";
import { CardActions } from "./card-actions";

export const metadata = { title: "Staff ID card" };
export const dynamic = "force-dynamic";

export default async function StaffCardPage({ params }: { params: { id: string } }) {
  const access = await getStaffAccess();
  if (!access) redirect("/login");

  const employee = await prisma.employee.findUnique({
    where: { id: params.id },
    include: { user: { select: { id: true, image: true } } },
  });
  if (!employee) notFound();

  // People who manage employees see every card; everyone else only their own.
  const ownCard = employee.user?.id === access.user.id;
  if (!access.permissions.employees.view && !ownCard) redirect("/admin?denied=1");

  const qrImage = await staffCardQr(employee.cardToken);
  const verifyUrl = staffCardUrl(employee.cardToken);

  return (
    <div>
      <style>{`@media print {
        body * { visibility: hidden !important; }
        #staff-card, #staff-card * { visibility: visible !important; }
        #staff-card { position: fixed; left: 0; top: 0; box-shadow: none !important; width: 54mm !important; }
        @page { size: auto; margin: 10mm; }
      }`}</style>

      {access.permissions.employees.view && (
        <Link href="/admin/employees" className="text-sm text-muted-foreground hover:text-foreground">← Back to employees</Link>
      )}
      <h1 className="mt-3 font-display text-3xl">{ownCard ? "My staff card" : `${employee.fullName}'s staff card`}</h1>
      <p className="mt-1 text-muted-foreground">
        Anyone can scan the QR code to check that this person works for Explorer.
      </p>

      <div className="mt-8 grid items-start gap-10 lg:grid-cols-[auto_1fr]">
        <div className="rounded-3xl bg-gradient-to-br from-secondary to-secondary/30 p-8 sm:p-12">
          <StaffIdCard
            card={{
              fullName: employee.fullName,
              position: employee.position,
              department: employee.department,
              number: staffNumber(employee.employeeNo),
              photo: employee.user?.image ?? null,
              qrImage,
              since: format(employee.startDate, "MMM yyyy"),
              active: employee.status !== "LEFT",
            }}
          />
        </div>

        <CardActions
          employeeId={employee.id}
          name={employee.fullName}
          qrImage={qrImage}
          verifyUrl={verifyUrl}
          canReissue={access.permissions.employees.edit}
          hasPhoto={Boolean(employee.user?.image)}
        />
      </div>
    </div>
  );
}
