import { getDealSettings } from "@/lib/queries-deals";

import { DealSettingsForm } from "./deal-settings-form";
import { requirePageAccess } from "@/lib/permissions";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  await requirePageAccess("settings");
  const settings = await getDealSettings();

  return (
    <div className="max-w-xl">
      <h1 className="font-display text-3xl">Settings</h1>
      <p className="mt-1 text-muted-foreground">Site-wide content and configuration.</p>

      <div className="mt-8 rounded-2xl border border-border bg-card p-6">
        <h2 className="font-display text-xl">Save Your Budget</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          The &ldquo;Save Your Budget&rdquo; section shows published tours with an upcoming date and a special
          price set by discount percentage under Tour dates. Each discount runs until the end date you choose
          there (or until departure), then leaves this section on its own.
        </p>
        <DealSettingsForm
          initial={{
            dealsEnabled: settings.dealsEnabled,
            dealsLimit: settings.dealsLimit,
          }}
        />
      </div>
    </div>
  );
}
