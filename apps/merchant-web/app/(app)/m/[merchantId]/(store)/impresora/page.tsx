import { PageHeader } from "@/components/page-header";
import { SettingsSection } from "@/components/settings-section";

import { PrintSettingsForm } from "../../orders/print";

export default function PrinterPage() {
  return (
    <>
      <PageHeader title="Impresora" />
      <SettingsSection title="Comanda y ticket" description="Vale para esta computadora: configurala en la que tiene la térmica enchufada.">
        <div className="max-w-xl">
          <PrintSettingsForm />
        </div>
      </SettingsSection>
    </>
  );
}
