"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** El Select de shadcn dentro de un formulario: manda el valor en `name`, con el tamaño de los inputs. */
export function FormSelect({
  id,
  name,
  options,
  defaultValue,
  placeholder,
  required,
  disabled,
  onValueChange,
  ...aria
}: {
  id: string;
  name: string;
  options: { value: string; label: string }[];
  /** "" sin elegir. */
  defaultValue: string;
  placeholder?: string;
  required?: boolean;
  /** Deshabilitado no viaja en el FormData, como un <select>. */
  disabled?: boolean;
  onValueChange?: (value: string) => void;
  "aria-invalid"?: boolean | undefined;
  "aria-describedby"?: string | undefined;
}) {
  return (
    <Select items={options} name={disabled ? undefined : name} defaultValue={defaultValue || null} required={required} disabled={disabled} onValueChange={(v) => v && onValueChange?.(v)}>
      <SelectTrigger
        id={id}
        className="w-full text-base data-[size=default]:h-9 pointer-coarse:data-[size=default]:h-11 md:text-sm"
        {...aria}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className="py-1.5 pointer-coarse:py-2.5">
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
