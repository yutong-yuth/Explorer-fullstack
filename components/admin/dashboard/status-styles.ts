/** Booking status colours, shared by the dashboard's server parts and its charts. */
export const STATUS_STYLES = {
  CONFIRMED: { label: "Confirmed", color: "#10b981", dot: "bg-emerald-500" },
  PENDING: { label: "Pending", color: "#f59e0b", dot: "bg-amber-500" },
  COMPLETED: { label: "Completed", color: "#0ea5e9", dot: "bg-sky-500" },
  CANCELLED: { label: "Cancelled", color: "#f43f5e", dot: "bg-rose-500" },
} as const;
