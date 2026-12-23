import { ApiError, unwrap } from "@pedilo/api-client";
import { CHAT_QUICK_REPLIES, chatRetryKeys } from "@pedilo/domain";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { ErrorState } from "@/components/ui";
import { OrderChat } from "@/components/order-chat";
import { api } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { useLiveChannel } from "@/lib/live";
import { useMyOrders } from "@/lib/my-orders";
import { useTheme } from "@/lib/theme";

type Thread = "MERCHANT" | "COURIER";

/** Chat del pedido con el comercio o con el repartidor (ADR 0058). Se refresca cada pocos segundos. */
export default function OrderChatScreen() {
  const t = useTheme();
  const router = useRouter();
  const { orderId, thread: rawThread } = useLocalSearchParams<{ orderId: string; thread?: string }>();
  const thread: Thread = rawThread === "COURIER" ? "COURIER" : "MERCHANT";
  const token = useMyOrders().tokenFor(orderId);
  const queryClient = useQueryClient();
  const key = ["chat", orderId, thread];
  const params = { params: { path: { orderId, thread }, header: { "x-order-token": token! } } };

  // En vivo (ADR 0059): el mensaje nuevo llega solo; la consulta cada 4 s queda de respaldo.
  const live = useLiveChannel(
    token ? `${API_URL}/v1/public/orders/${orderId}/live` : null,
    () => ({ "x-order-token": token! }),
    (name, data) => {
      if (name === "ready" || (name === "chat" && (data as { thread?: string }).thread === thread)) void queryClient.invalidateQueries({ queryKey: key });
    },
  );
  const chat = useQuery({
    queryKey: key,
    queryFn: () => unwrap(api.GET("/v1/public/orders/{orderId}/chat/{thread}", params)),
    enabled: Boolean(token),
    refetchInterval: (q) => (q.state.data?.open === false && !q.state.data.blocked ? false : live ? 30_000 : 4_000),
  });
  const [retryKeys] = useState(() => chatRetryKeys());
  const send = useMutation({
    mutationFn: (body: string) => unwrap(api.POST("/v1/public/orders/{orderId}/chat/{thread}", { ...params, body: { body, clientKey: retryKeys.keyFor(body) } })),
    onSuccess: async (data, body) => {
      retryKeys.sent(body);
      // Una consulta que salió antes de mandar no tiene que tapar el mensaje nuevo.
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData(key, data);
      // El seguimiento muestra los «sin leer»: que se entere ya.
      void queryClient.invalidateQueries({ queryKey: ["order", orderId] });
    },
  });

  const back = () => (router.canGoBack() ? router.back() : router.replace(`/order/${orderId}`));

  // Con mensajes ya cargados, un corte de señal no los tapa ni borra lo que se está escribiendo.
  const lost = chat.error instanceof ApiError && chat.error.status === 404;
  if (!token || (chat.isError && (!chat.data || lost))) {
    return (
      <View style={{ flex: 1, backgroundColor: t.background, justifyContent: "center" }}>
        <ErrorState
          message={!token ? "No encontramos este pedido en este teléfono." : "No pudimos abrir la conversación."}
          onRetry={() => (token ? void chat.refetch() : router.replace("/"))}
        />
      </View>
    );
  }
  const data = chat.data;
  return (
    <OrderChat
      title={data?.counterpart ?? (thread === "COURIER" ? "Repartidor" : "Comercio")}
      subtitle={data ? `Pedido ${data.orderCode}` : "Cargando…"}
      messages={data?.messages ?? []}
      open={data?.open ?? false}
      closedNote={
        thread === "COURIER"
          ? "El envío terminó y la conversación quedó cerrada."
          : "El pedido terminó y la conversación quedó cerrada. Si hubo un problema, usá «Tengo un problema» en el pedido."
      }
      quickReplies={CHAT_QUICK_REPLIES[thread === "COURIER" ? "CUSTOMER_TO_COURIER" : "CUSTOMER_TO_MERCHANT"]}
      emptyNote={
        thread === "COURIER"
          ? "Escribile al repartidor si necesitás avisarle algo: el timbre, que bajás o cómo llegar."
          : "Escribile al comercio si tenés una pregunta sobre tu pedido."
      }
      sending={send.isPending}
      error={send.error ? (send.error instanceof ApiError ? send.error.message : "No se pudo mandar. Probá de nuevo.") : null}
      onSend={async (body) => {
        try {
          await send.mutateAsync(body);
          return true;
        } catch {
          return false;
        }
      }}
      onBack={back}
      safety={
        data
          ? {
              blocked: data.blocked,
              onBlock: async (blocked) => {
                try {
                  queryClient.setQueryData(key, await unwrap(api.PUT("/v1/public/orders/{orderId}/chat/{thread}/block", { ...params, body: { blocked } })));
                  return true;
                } catch {
                  return false;
                }
              },
              onReport: async (reason, note) => {
                try {
                  const { error } = await api.POST("/v1/public/orders/{orderId}/chat/{thread}/report", { ...params, body: { reason, ...(note && { note }) } });
                  return !error;
                } catch {
                  return false;
                }
              },
            }
          : null
      }
    />
  );
}
