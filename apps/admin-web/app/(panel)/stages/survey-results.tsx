import type { InterestResults } from "@pedilo/api-client";
import { formatARSWhole, INTEREST_AUDIENCES, type InterestAudience, RESULT_QUESTIONS, type SurveyAudience, surveyQuestions } from "@pedilo/domain";
import Link from "next/link";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { adminCall } from "@/lib/api";
import { AUDIENCE_LABEL } from "@/lib/audiences";
import { cn } from "@/lib/utils";

import { AnswerBars } from "./answer-bars";
import { Respondents } from "./respondents";

/** Lo que contestaron en la web, una pregunta por gráfico. `href`: la misma etapa con otro público. */
export async function SurveyResults({ audience, href }: { audience: InterestAudience; href: (audience: InterestAudience) => string }) {
  const results = await adminCall((api) => api.GET("/v1/admin/interest/results"));
  const { total, unfinished, questions, comments, merchantsLosing, lostPerMonthMinor, wantedMerchants } = results[audience];
  return (
    <div className="grid gap-6">
      <nav className="grid grid-cols-3 gap-2 sm:gap-4" aria-label="Quiénes contestaron">
        {INTEREST_AUDIENCES.map((a) => (
          <Link
            key={a}
            href={href(a)}
            scroll={false}
            aria-current={a === audience ? "page" : undefined}
            className={cn(
              "grid gap-1 rounded-xl border p-3 outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 sm:p-4",
              a === audience ? "border-foreground ring-1 ring-foreground" : "text-muted-foreground hover:bg-muted",
            )}
          >
            <span className="truncate text-xs sm:text-sm">{AUDIENCE_LABEL[a]}</span>
            <span className="text-2xl font-semibold text-foreground sm:text-3xl">{results[a].total}</span>
          </Link>
        ))}
      </nav>

      {total + unfinished === 0 && <p className="rounded-xl border py-12 text-center text-sm text-muted-foreground">Todavía no contestó nadie.</p>}

      {total + unfinished > 0 && <Who audience={audience} total={total} unfinished={unfinished} />}

      {lostPerMonthMinor !== null && (
        <Card>
          <CardContent className="grid gap-1">
            <p className="text-muted-foreground">Lo que un comercio deja de vender por mes</p>
            <p className="text-3xl font-semibold">{formatARSWhole(lostPerMonthMinor)}</p>
            <p className="text-muted-foreground">
              Es el valor del medio entre {merchantsLosing} {merchantsLosing === 1 ? "comercio que dijo" : "comercios que dijeron"} que se les caen pedidos.
            </p>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {RESULT_QUESTIONS[audience].map((q) => {
          const result = questions.find((r) => r.key === q.key);
          if (!result?.answered) return null;
          return (
            <Card key={q.key}>
              <CardHeader>
                <CardTitle>
                  <h3>{q.title}</h3>
                </CardTitle>
                <CardDescription>
                  {result.answered} {result.answered === 1 ? "respuesta" : "respuestas"}
                  {q.multiple && ". Podían elegir más de una"}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <AnswerBars question={q} result={result} />
              </CardContent>
            </Card>
          );
        })}
      </div>

      {wantedMerchants.length > 0 && <WantedMerchants items={wantedMerchants} />}

      {audience !== "COURIER" && comments.length > 0 && <Comments audience={audience} comments={comments} />}
    </div>
  );
}

/** Quiénes son: los que contestaron y los que dejaron el celular en la web sin contestar. */
async function Who({ audience, total, unfinished }: { audience: InterestAudience; total: number; unfinished: number }) {
  const page = (n: number) => adminCall((api) => api.GET("/v1/admin/interest", { params: { query: { audience, page: n } } }));
  const first = await page(1);
  const rest = await Promise.all(Array.from({ length: Math.max(0, Math.ceil(first.total / first.pageSize) - 1) }, (_, i) => page(i + 2)));
  const people = [first, ...rest].flatMap((r) => r.items);
  const anonymous = total + unfinished - people.length;
  return (
    <section className="grid gap-2">
      <h3 className="text-base font-medium">Quiénes son</h3>
      {people.length > 0 && <Respondents people={people} hasSurvey={audience !== "COURIER"} />}
      {unfinished > 0 && (
        <p className="text-sm text-muted-foreground">
          {unfinished === 1 ? "1 no terminó el cuestionario y no suma" : `${unfinished} no terminaron el cuestionario y no suman`} en los resultados.
        </p>
      )}
      {anonymous > 0 && (
        <p className="text-sm text-muted-foreground">
          {anonymous === 1 ? "1 respuesta más llegó sin datos" : `${anonymous} respuestas más llegaron sin datos`}, de cuando no eran obligatorios.
        </p>
      )}
    </section>
  );
}

/** Los comercios que nombraron los clientes: para decirle a cada uno cuántos vecinos lo quieren en Voyya. */
function WantedMerchants({ items }: { items: InterestResults["CUSTOMER"]["wantedMerchants"] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h3>Qué comercios quieren encontrar</h3>
        </CardTitle>
        <CardDescription>Se juntan los que escribieron el mismo nombre de distintas formas</CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="divide-y">
          {items.map(({ name, count }) => (
            <li key={name} className="flex items-baseline justify-between gap-4 py-2">
              <span className="min-w-0 break-words">{name}</span>
              <span className="shrink-0 text-muted-foreground tabular-nums">
                {count} {count === 1 ? "vecino" : "vecinos"}
              </span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

const SHOWN = 5;

/** Lo que escribieron, sin decir quién. */
function Comments({ audience, comments }: { audience: SurveyAudience; comments: InterestResults["CUSTOMER"]["comments"] }) {
  const questions = surveyQuestions(audience);
  return (
    <section className="grid gap-4">
      <h3 className="text-base font-medium">Lo que escribieron</h3>
      <div className="grid gap-4 md:grid-cols-2">
        {comments.map(({ question, texts }) => {
          const q = questions.find((x) => x.key === question);
          return (
            <Card key={question}>
              <CardHeader>
                <CardTitle>
                  <h4>{q?.title ?? q?.label ?? "Qué los haría dudar"}</h4>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Texts texts={texts.slice(0, SHOWN)} />
                {texts.length > SHOWN && (
                  <details>
                    <summary className="w-fit cursor-pointer py-2 underline underline-offset-4">Ver {texts.length - SHOWN} más</summary>
                    <Texts texts={texts.slice(SHOWN)} />
                  </details>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </section>
  );
}

function Texts({ texts }: { texts: string[] }) {
  return (
    <ul className="divide-y">
      {texts.map((text, i) => (
        <li key={i} className="py-2 break-words whitespace-pre-line">
          {text}
        </li>
      ))}
    </ul>
  );
}
