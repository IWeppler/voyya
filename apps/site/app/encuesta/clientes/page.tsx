import { SurveyPage } from "@/components/survey-page";
import { surveyMetadata } from "@/lib/survey-metadata";

export const metadata = surveyMetadata("¿Cómo pedís en Tostado?", "Contanos cómo pedís hoy. Son dos minutos y no hace falta dejar tus datos.", "/encuesta/clientes");

export default function CustomerSurveyPage() {
  return <SurveyPage audience="CUSTOMER" title="¿Cómo pedís en Tostado?" text="Son dos minutos." />;
}
