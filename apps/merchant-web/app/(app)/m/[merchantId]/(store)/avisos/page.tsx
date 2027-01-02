import { PageHeader } from "@/components/page-header";
import { InstallCard } from "@/components/pwa";
import { SettingsSection } from "@/components/settings-section";

import { AlertPreferences } from "../../order-alerts";

/** Avisos de este navegador: cada dispositivo se configura aparte (ADR 0070 y 0099). */
export default function AlertsPage() {
  return (
    <>
      <PageHeader title="Avisos" />
      <SettingsSection>
        <div className="grid max-w-xl gap-5">
          <InstallCard always />
          <AlertPreferences />
        </div>
      </SettingsSection>
    </>
  );
}
