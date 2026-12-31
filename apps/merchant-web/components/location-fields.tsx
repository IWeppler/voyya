"use client";

import type { Branch, City } from "@pedilo/api-client";
import { formatPoint } from "@pedilo/web-utils";
import { useRef } from "react";

import { FormField, fieldA11y } from "@/components/form-field";
import { FormSelect } from "@/components/form-select";
import { LocationPicker, type LocationPickerHandle } from "@/components/location-picker";
import { Input } from "@/components/ui/input";

/**
 * Dónde está el comercio y cómo entrega. Por detrás es la única sucursal del comercio (la API
 * admite varias, el panel no las muestra). Lo usan el alta guiada y la página «Local y entregas».
 */
export function LocationFields({
  cities,
  branch,
  values,
  errors,
  withDelivery = true,
}: {
  cities: City[];
  branch?: Branch;
  /** El alta pregunta las formas de entrega en su propio paso. */
  withDelivery?: boolean;
  /** Lo que mandó el usuario, si el form volvió con errores. */
  values?: Record<string, string>;
  errors: Record<string, string | undefined>;
}) {
  const value = (key: string, fallback: string) => values?.[key] ?? fallback;
  const checked = (key: string, fallback: boolean) => (values ? values[key] === "on" : fallback);

  const map = useRef<LocationPickerHandle>(null);
  const savedCoords = branch?.lat != null && branch.lng != null ? formatPoint({ lat: branch.lat, lng: branch.lng }) : "";

  return (
    <>
      {cities.length === 1 ? (
        <input type="hidden" name="cityId" value={cities[0]!.id} />
      ) : (
        <FormField id="cityId" label="Ciudad" error={errors.cityId}>
          <FormSelect
            {...fieldA11y("cityId", errors.cityId)}
            options={cities.map((c) => ({ value: c.id, label: `${c.name}, ${c.province}` }))}
            defaultValue={value("cityId", branch?.cityId ?? cities[0]?.id ?? "")}
            required
            onValueChange={(cityId) => map.current?.cityChanged(cityId)}
          />
        </FormField>
      )}

      <FormField id="addressLine" label="Dirección del local" error={errors.addressLine}>
        <Input
          {...fieldA11y("addressLine", errors.addressLine)}
          defaultValue={value("addressLine", branch?.addressLine ?? "")}
          required
          minLength={3}
          maxLength={160}
          placeholder="San Martín 123"
          onBlur={() => map.current?.addressChanged()}
        />
      </FormField>

      <FormField
        id="addressNotes"
        label="Indicaciones (opcional)"
        error={errors.addressNotes}
        hint="Para que te encuentren el cliente que retira y el repartidor."
      >
        <Input
          {...fieldA11y("addressNotes", errors.addressNotes)}
          defaultValue={value("addressNotes", branch?.addressNotes ?? "")}
          maxLength={200}
          placeholder="Frente a la plaza, portón verde"
        />
      </FormField>

      <LocationPicker ref={map} cities={cities} saved={savedCoords} initial={value("coords", savedCoords)} error={errors.coords} />

      {withDelivery && (
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">Formas de entrega</legend>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="acceptsPickup" defaultChecked={checked("acceptsPickup", branch?.acceptsPickup ?? true)} className="size-4 accent-primary" />
            Retiro en el local
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="acceptsDelivery" defaultChecked={checked("acceptsDelivery", branch?.acceptsDelivery ?? false)} className="size-4 accent-primary" />
            Envío a domicilio (después cargás las zonas y tarifas)
          </label>
        </fieldset>
      )}
    </>
  );
}
