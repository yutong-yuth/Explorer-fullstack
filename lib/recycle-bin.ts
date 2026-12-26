import { Prisma, type Role } from "@prisma/client";

import { prisma } from "@/lib/db";
import { staffNumber } from "@/lib/staff-card";

/**
 * Recycle bin.
 *
 * Deleting something in the admin area first saves a snapshot of it — together with every row
 * the database deletes along with it (a tour's photos, itinerary and dates; an employee's salary,
 * time-off and attendance records ...) — and then deletes it as before. Restoring puts those rows
 * back with their original ids, so links, staff numbers and photos all come back as they were.
 */

type Tx = Prisma.TransactionClient;
type Row = Record<string, unknown>;

export const BIN_KINDS = {
  country: "Country",
  destination: "Destination",
  tour: "Tour",
  tourDate: "Departure date",
  review: "Review",
  employee: "Employee",
  leave: "Time off request",
  salary: "Salary record",
  teamMember: "Team member",
} as const;
export type BinKind = keyof typeof BIN_KINDS;

/** Tables a snapshot can hold, in the order they are restored (parents before children). */
const TABLE_ORDER = [
  "country",
  "destination",
  "tour",
  "tourImage",
  "itineraryItem",
  "tourDate",
  "favorite",
  "review",
  "employee",
  "salaryPayment",
  "leaveRequest",
  "attendance",
  "teamMember",
] as const;
type Table = (typeof TABLE_ORDER)[number];

interface Snapshot {
  version: 1;
  tables: { table: Table; rows: Row[] }[];
  /** Links the delete cleared (set to null) that a restore puts back. */
  relinks: { table: "review" | "employee"; field: "tourId" | "managerId"; value: string; ids: string[] }[];
  /** The login role an employee had before deleting them demoted it to customer. */
  userRole?: { userId: string; role: Role };
}

interface Captured {
  label: string;
  detail?: string;
  summary?: string;
  snapshot: Snapshot;
}

/** A restore that can't go ahead; the message is shown to the Boss as is. */
export class RestoreError extends Error {}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function summarize(parts: [number, string][]) {
  const text = parts.filter(([count]) => count > 0).map(([count, word]) => plural(count, word)).join(", ");
  return text || undefined;
}

// ---------------------------------------------------------------------------
// Capturing
// ---------------------------------------------------------------------------

/** Tours plus everything deleted with them, and the reviews whose tour link gets cleared. */
async function captureTours(tx: Tx, tourIds: string[]) {
  if (tourIds.length === 0) {
    return { tables: [] as Snapshot["tables"], relinks: [] as Snapshot["relinks"], counts: { tours: 0, photos: 0, dates: 0 } };
  }
  const where = { tourId: { in: tourIds } };
  const tours = await tx.tour.findMany({ where: { id: { in: tourIds } } });
  const images = await tx.tourImage.findMany({ where });
  const itinerary = await tx.itineraryItem.findMany({ where });
  const dates = await tx.tourDate.findMany({ where });
  const favorites = await tx.favorite.findMany({ where });
  const reviews = await tx.review.findMany({ where, select: { id: true, tourId: true } });

  const relinks: Snapshot["relinks"] = tourIds
    .map((tourId) => ({
      table: "review" as const,
      field: "tourId" as const,
      value: tourId,
      ids: reviews.filter((review) => review.tourId === tourId).map((review) => review.id),
    }))
    .filter((link) => link.ids.length > 0);

  return {
    tables: [
      { table: "tour" as const, rows: tours },
      { table: "tourImage" as const, rows: images },
      { table: "itineraryItem" as const, rows: itinerary },
      { table: "tourDate" as const, rows: dates },
      { table: "favorite" as const, rows: favorites },
    ],
    relinks,
    counts: { tours: tours.length, photos: images.length, dates: dates.length },
  };
}

function snapshotOf(tables: Snapshot["tables"], relinks: Snapshot["relinks"] = [], userRole?: Snapshot["userRole"]): Snapshot {
  return { version: 1, tables: tables.filter((group) => group.rows.length > 0), relinks, ...(userRole ? { userRole } : {}) };
}

/** Reads the item and everything deleted with it. Exported for tests. */
export async function captureItem(tx: Tx, kind: BinKind, id: string): Promise<Captured | null> {
  switch (kind) {
    case "tour": {
      const tour = await tx.tour.findUnique({ where: { id }, include: { destination: { select: { name: true } }, country: { select: { name: true } } } });
      if (!tour) return null;
      const captured = await captureTours(tx, [id]);
      return {
        label: tour.title,
        detail: `${tour.destination.name}, ${tour.country.name}`,
        summary: summarize([[captured.counts.photos, "photo"], [captured.counts.dates, "departure date"]]),
        snapshot: snapshotOf(captured.tables, captured.relinks),
      };
    }
    case "destination": {
      const destination = await tx.destination.findUnique({ where: { id }, include: { country: { select: { name: true } } } });
      if (!destination) return null;
      const tourIds = (await tx.tour.findMany({ where: { destinationId: id }, select: { id: true } })).map((tour) => tour.id);
      const captured = await captureTours(tx, tourIds);
      const { country: _country, ...row } = destination;
      return {
        label: destination.name,
        detail: destination.country.name,
        summary: summarize([[captured.counts.tours, "tour"], [captured.counts.dates, "departure date"]]),
        snapshot: snapshotOf([{ table: "destination", rows: [row] }, ...captured.tables], captured.relinks),
      };
    }
    case "country": {
      const country = await tx.country.findUnique({ where: { id } });
      if (!country) return null;
      const destinations = await tx.destination.findMany({ where: { countryId: id } });
      const tourIds = (
        await tx.tour.findMany({
          where: { OR: [{ countryId: id }, { destinationId: { in: destinations.map((destination) => destination.id) } }] },
          select: { id: true },
        })
      ).map((tour) => tour.id);
      const captured = await captureTours(tx, tourIds);
      return {
        label: country.name,
        summary: summarize([[destinations.length, "destination"], [captured.counts.tours, "tour"], [captured.counts.dates, "departure date"]]),
        snapshot: snapshotOf(
          [{ table: "country", rows: [country] }, { table: "destination", rows: destinations }, ...captured.tables],
          captured.relinks
        ),
      };
    }
    case "tourDate": {
      const date = await tx.tourDate.findUnique({ where: { id }, include: { tour: { select: { title: true } } } });
      if (!date) return null;
      const { tour, ...row } = date;
      const day = (value: Date) => value.toISOString().slice(0, 10);
      return { label: `${day(date.startDate)} → ${day(date.endDate)}`, detail: tour.title, snapshot: snapshotOf([{ table: "tourDate", rows: [row] }]) };
    }
    case "review": {
      const review = await tx.review.findUnique({ where: { id }, include: { user: { select: { name: true } }, tour: { select: { title: true } } } });
      if (!review) return null;
      const { user, tour, ...row } = review;
      return {
        label: review.title || `${review.rating}★ review`,
        detail: [user.name, tour?.title].filter(Boolean).join(" · "),
        snapshot: snapshotOf([{ table: "review", rows: [row] }]),
      };
    }
    case "employee": {
      const employee = await tx.employee.findUnique({ where: { id }, include: { user: { select: { id: true, role: true } } } });
      if (!employee) return null;
      const { user, ...row } = employee;
      const salary = await tx.salaryPayment.findMany({ where: { employeeId: id } });
      const leave = await tx.leaveRequest.findMany({ where: { employeeId: id } });
      const attendance = await tx.attendance.findMany({ where: { employeeId: id } });
      const reports = await tx.employee.findMany({ where: { managerId: id }, select: { id: true } });
      return {
        label: `${employee.fullName} (${staffNumber(employee.employeeNo)})`,
        detail: `${employee.position} · ${employee.department}`,
        summary: summarize([[salary.length, "salary record"], [leave.length, "time off request"], [attendance.length, "attendance day"]]),
        snapshot: snapshotOf(
          [
            { table: "employee", rows: [row] },
            { table: "salaryPayment", rows: salary },
            { table: "leaveRequest", rows: leave },
            { table: "attendance", rows: attendance },
          ],
          reports.length ? [{ table: "employee", field: "managerId", value: id, ids: reports.map((report) => report.id) }] : [],
          user && user.role !== "USER" ? { userId: user.id, role: user.role } : undefined
        ),
      };
    }
    case "leave": {
      const leave = await tx.leaveRequest.findUnique({ where: { id }, include: { employee: { select: { fullName: true } } } });
      if (!leave) return null;
      const { employee, ...row } = leave;
      const day = (value: Date) => value.toISOString().slice(0, 10);
      return {
        label: `${employee.fullName}: ${leave.type.toLowerCase()} leave`,
        detail: `${day(leave.startDate)} → ${day(leave.endDate)}`,
        snapshot: snapshotOf([{ table: "leaveRequest", rows: [row] }]),
      };
    }
    case "salary": {
      const payment = await tx.salaryPayment.findUnique({ where: { id }, include: { employee: { select: { fullName: true } } } });
      if (!payment) return null;
      const { employee, ...row } = payment;
      return {
        label: `${employee.fullName}: ${payment.periodYear}-${String(payment.periodMonth).padStart(2, "0")} salary`,
        detail: `Net ${new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(payment.netPay / 100)} · ${payment.status.toLowerCase()}`,
        snapshot: snapshotOf([{ table: "salaryPayment", rows: [row] }]),
      };
    }
    case "teamMember": {
      const member = await tx.teamMember.findUnique({ where: { id } });
      if (!member) return null;
      return { label: member.name, detail: member.role, snapshot: snapshotOf([{ table: "teamMember", rows: [member] }]) };
    }
  }
}

/**
 * Saves a snapshot of the item in the recycle bin and deletes it, in one transaction: if the delete
 * fails (for example because bookings still point at it), nothing is added to the bin either.
 * Returns false when the item no longer exists.
 */
export async function moveToBin(kind: BinKind, id: string, remove: (tx: Tx) => Promise<unknown>) {
  // Loaded here rather than at the top so the snapshot code also runs outside Next.js (tests, scripts).
  const { getStaffAccess } = await import("@/lib/permissions");
  const access = await getStaffAccess();
  return prisma.$transaction(async (tx) => {
    const captured = await captureItem(tx, kind, id);
    if (!captured) return false;
    await tx.deletedItem.create({
      data: {
        kind,
        label: captured.label,
        detail: captured.detail ?? null,
        summary: captured.summary ?? null,
        // Dates become ISO strings; Prisma accepts those back when restoring.
        snapshot: JSON.parse(JSON.stringify(captured.snapshot)) as Prisma.InputJsonObject,
        deletedById: access?.user.id ?? null,
        deletedByName: access?.user.name ?? "Unknown",
      },
    });
    await remove(tx);
    return true;
  });
}

// ---------------------------------------------------------------------------
// Restoring
// ---------------------------------------------------------------------------

type IdTable = "region" | "country" | "destination" | "tour" | "user" | "booking" | "employee";

/** Which of these ids still exist in a table. */
async function existingIds(tx: Tx, table: IdTable, ids: (string | null | undefined)[]) {
  const wanted = Array.from(new Set(ids.filter((value): value is string => Boolean(value))));
  if (wanted.length === 0) return new Set<string>();
  const where = { id: { in: wanted } };
  const select = { id: true } as const;
  const found =
    table === "region" ? await tx.region.findMany({ where, select })
    : table === "country" ? await tx.country.findMany({ where, select })
    : table === "destination" ? await tx.destination.findMany({ where, select })
    : table === "tour" ? await tx.tour.findMany({ where, select })
    : table === "user" ? await tx.user.findMany({ where, select })
    : table === "booking" ? await tx.booking.findMany({ where, select })
    : await tx.employee.findMany({ where, select });
  return new Set(found.map((row) => row.id));
}

async function insertRows(tx: Tx, table: Table, rows: Row[]) {
  if (rows.length === 0) return;
  switch (table) {
    case "country": return tx.country.createMany({ data: rows as Prisma.CountryCreateManyInput[] });
    case "destination": return tx.destination.createMany({ data: rows as Prisma.DestinationCreateManyInput[] });
    case "tour": return tx.tour.createMany({ data: rows as Prisma.TourCreateManyInput[] });
    case "tourImage": return tx.tourImage.createMany({ data: rows as Prisma.TourImageCreateManyInput[] });
    case "itineraryItem": return tx.itineraryItem.createMany({ data: rows as Prisma.ItineraryItemCreateManyInput[] });
    case "tourDate": return tx.tourDate.createMany({ data: rows as Prisma.TourDateCreateManyInput[] });
    case "favorite": return tx.favorite.createMany({ data: rows as Prisma.FavoriteCreateManyInput[], skipDuplicates: true });
    case "review": return tx.review.createMany({ data: rows as Prisma.ReviewCreateManyInput[] });
    case "employee": return tx.employee.createMany({ data: rows as Prisma.EmployeeCreateManyInput[] });
    case "salaryPayment": return tx.salaryPayment.createMany({ data: rows as Prisma.SalaryPaymentCreateManyInput[] });
    case "leaveRequest": return tx.leaveRequest.createMany({ data: rows as Prisma.LeaveRequestCreateManyInput[] });
    case "attendance": return tx.attendance.createMany({ data: rows as Prisma.AttendanceCreateManyInput[], skipDuplicates: true });
    case "teamMember": return tx.teamMember.createMany({ data: rows as Prisma.TeamMemberCreateManyInput[] });
  }
}

const PARENT_WORD: Partial<Record<IdTable, string>> = {
  country: "country",
  destination: "destination",
  tour: "tour",
  employee: "employee",
};

/**
 * Required parents must exist (or come back in the same restore); optional links that point at
 * something deleted since are cleared instead of blocking the restore.
 */
async function prepareRows(tx: Tx, snapshot: Snapshot) {
  const rowsOf = (table: Table) => snapshot.tables.find((group) => group.table === table)?.rows ?? [];
  const restoringIds = (table: Table) => new Set(rowsOf(table).map((row) => row.id as string));
  const prepared = new Map<Table, Row[]>(snapshot.tables.map((group) => [group.table, group.rows.map((row) => ({ ...row }))]));

  async function requireParent(table: Table, field: string, parent: IdTable & Table) {
    const rows = prepared.get(table) ?? [];
    const comingBack = restoringIds(parent);
    const present = await existingIds(tx, parent, rows.map((row) => row[field] as string));
    if (rows.some((row) => !comingBack.has(row[field] as string) && !present.has(row[field] as string))) {
      throw new RestoreError(`The ${PARENT_WORD[parent]} this belongs to has been deleted. Restore that ${PARENT_WORD[parent]} first, then try again.`);
    }
  }

  async function clearMissing(table: Table, field: string, parent: IdTable) {
    const rows = prepared.get(table) ?? [];
    const comingBack = parent === "employee" || parent === "tour" ? restoringIds(parent) : new Set<string>();
    const present = await existingIds(tx, parent, rows.map((row) => row[field] as string | null));
    for (const row of rows) {
      const value = row[field] as string | null;
      if (value && !present.has(value) && !comingBack.has(value)) row[field] = null;
    }
  }

  await clearMissing("country", "regionId", "region");
  await requireParent("destination", "countryId", "country");
  await requireParent("tour", "countryId", "country");
  await requireParent("tour", "destinationId", "destination");
  for (const table of ["tourImage", "itineraryItem", "tourDate", "favorite"] as const) await requireParent(table, "tourId", "tour");

  // Favorites of customers whose account is gone are simply dropped.
  const favorites = prepared.get("favorite") ?? [];
  if (favorites.length) {
    const users = await existingIds(tx, "user", favorites.map((row) => row.userId as string));
    prepared.set("favorite", favorites.filter((row) => users.has(row.userId as string)));
  }

  const reviews = prepared.get("review") ?? [];
  if (reviews.length) {
    const users = await existingIds(tx, "user", reviews.map((row) => row.userId as string));
    if (reviews.some((row) => !users.has(row.userId as string))) {
      throw new RestoreError("The customer who wrote this review no longer has an account, so it can't be restored.");
    }
    await clearMissing("review", "tourId", "tour");
    await clearMissing("review", "bookingId", "booking");
    await clearMissing("review", "reviewedById", "user");
  }

  const employees = prepared.get("employee") ?? [];
  if (employees.length) {
    await clearMissing("employee", "managerId", "employee");
    await clearMissing("employee", "userId", "user");
    // A login that was linked to someone else in the meantime stays with them.
    for (const row of employees) {
      if (row.userId && (await tx.employee.findUnique({ where: { userId: row.userId as string }, select: { id: true } }))) row.userId = null;
    }
  }
  for (const table of ["salaryPayment", "leaveRequest", "attendance"] as const) await requireParent(table, "employeeId", "employee");

  return prepared;
}

const UNIQUE_WORDS: Record<string, string> = {
  slug: "web address (slug)",
  name: "name",
  title: "title",
  employeeNo: "employee ID",
  cardToken: "ID card",
  userId: "login",
  bookingId: "booking",
};

/** Puts a snapshot back. Throws RestoreError with a readable reason when it can't. */
export async function restoreSnapshot(tx: Tx, raw: Prisma.JsonValue) {
  const snapshot = raw as unknown as Snapshot;
  if (!snapshot || snapshot.version !== 1) throw new RestoreError("This item was saved in an older format and can't be restored.");

  const prepared = await prepareRows(tx, snapshot);
  try {
    for (const table of TABLE_ORDER) await insertRows(tx, table, prepared.get(table) ?? []);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const target = ([] as string[]).concat((error.meta?.target as string[] | string | undefined) ?? []).join(" ");
      const field = Object.keys(UNIQUE_WORDS).find((key) => target.includes(key));
      throw new RestoreError(
        `Something added since then already uses the same ${field ? UNIQUE_WORDS[field] : "details"}. Rename or delete that one first, then restore again.`
      );
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      throw new RestoreError("Something this belongs to has been deleted. Restore that first, then try again.");
    }
    throw error;
  }

  for (const link of snapshot.relinks) {
    const where = { id: { in: link.ids }, [link.field]: null };
    if (link.table === "review") await tx.review.updateMany({ where, data: { tourId: link.value } });
    else await tx.employee.updateMany({ where, data: { managerId: link.value } });
  }

  // Give back the admin role the delete took away, unless the account was changed since.
  const employeeRows = prepared.get("employee") ?? [];
  if (snapshot.userRole && employeeRows.some((row) => row.userId === snapshot.userRole!.userId)) {
    await tx.user.updateMany({ where: { id: snapshot.userRole.userId, role: "USER" }, data: { role: snapshot.userRole.role } });
  }
}
