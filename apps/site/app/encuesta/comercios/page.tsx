import { SurveyPage } from "@/components/survey-page";
import { surveyMetadata } from "@/lib/survey-metadata";

export const metadata = surveyMetadata("Contanos de tu comercio", "Un cuestionario corto para comercios de Tostado. Calculás cuánto dejás de vender por mes.", "/encuesta/comercios");

export default function MerchantSurveyPage() {
  return <SurveyPage audience="MERCHANT" title="Contanos de tu comercio" text="Son dos minutos." />;
}
