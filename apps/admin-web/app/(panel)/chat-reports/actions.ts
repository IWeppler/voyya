"use server";

import { errorToFormState, type FormState, formValues, text } from "@pedilo/web-utils";
import { revalidatePath } from "next/cache";

import { adminCall } from "@/lib/api";

export async function resolveReport(reportId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  try {
    await adminCall((api) =>
      api.POST("/v1/admin/chat-reports/{reportId}/resolve", { params: { path: { reportId } }, body: { resolution: text(formData, "resolution") } }),
    );
  } catch (err) {
    return errorToFormState(err, values);
  }
  revalidatePath("/chat-reports");
  return { saved: true };
}
