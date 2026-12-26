/**
 * The company's departments and the positions (job titles) in each one.
 * Choosing a position on the employee form fills in its department automatically.
 * Edit this list to add a department or position; the form and the server both use it.
 */
export const DEPARTMENTS = [
  { name: "Management", positions: ["Director", "General Manager", "Assistant Manager"] },
  { name: "Operations", positions: ["Operations Manager", "Tour Coordinator", "Operations Assistant"] },
  { name: "Sales & Reservations", positions: ["Sales Manager", "Reservations Agent", "Sales Executive"] },
  { name: "Customer Care", positions: ["Customer Care Lead", "Support Agent"] },
  { name: "Marketing & Content", positions: ["Marketing Manager", "Marketing Officer", "Content Writer", "Photographer"] },
  { name: "Finance & HR", positions: ["Finance Manager", "Accountant", "HR Officer"] },
] as const;

export const DEPARTMENT_NAMES: readonly string[] = DEPARTMENTS.map((department) => department.name);

const byPosition = new Map<string, { position: string; department: string }>(
  DEPARTMENTS.flatMap((department) =>
    department.positions.map((position) => [position.toLowerCase(), { position, department: department.name }] as const)
  )
);

/**
 * The listed position matching this title (any letter case, extra spaces ignored), with its department.
 * Null for a position that is not in the list.
 */
export function findPosition(title: string) {
  return byPosition.get(title.trim().replace(/\s+/g, " ").toLowerCase()) ?? null;
}
