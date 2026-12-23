import { ApiError, unwrap } from "@pedilo/api-client";
import { CHAT_QUICK_REPLIES, chatRetryKeys } from "@pedilo/domain";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { OrderChat } from "@/components/order-chat";
import { Text } from "@/components/text";
import { api } from "@/lib/api";
import { space, useTheme } from "@/lib/theme";

/** Chat con el cliente de un reparto (ADR 0058). Sin teléfonos de por medio. */
export default function DeliveryChatScreen() {
  const t = useTheme();
  const router = useRouter();
  const { deliveryId } = useLocalSearchParams<{ deliveryId: string }>();
  const queryClient = useQueryClient();
  const key = ["courier", "chat", deliveryId];
  const params = { params: { path: { deliveryId } } };

  const chat = useQuery({
    queryKey: key,
    queryFn: () => unwrap(api.GET("/v1/courier/deliveries/{deliveryId}/chat", params)),
    refetchInterval: (q) => (q.state.data?.open === false && !q.state.data.blocked ? false : 4_000),
  });
  const [retryKeys] = useState(() => chatRetryKeys());
  const send = useMutation({
    mutationFn: (body: string) => unwrap(api.POST("/v1/courier/deliveries/{deliveryId}/chat", { ...params, body: { body, clientKey: retryKeys.keyFor(body) } })),
    onSuccess: async (data, body) => {
      retryKeys.sent(body);
      // Una consulta que salió antes de mandar no tiene que tapar el mensaje nuevo.
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData(key, data);
      void queryClient.invalidateQueries({ queryKey: ["courier", "deliveries"] });
    },
  });
  const back = () => (router.canGoBack() ? router.back() : router.replace("/active"));

  // Con mensajes ya cargados, un corte de señal no los tapa ni borra lo que se está escribiendo.
  const lost = chat.error instanceof ApiError && chat.error.status === 404;
  if (chat.isError && (!chat.data || lost)) {
    return (
      <View style={{ flex: 1, backgroundColor: t.background, justifyContent: "center", padding: space.xl, gap: space.md }}>
        <Text style={{ color: t.text, textAlign: "center", fontSize: 16 }}>
          {lost
            ? "Esta conversación ya no es tuya: el envío se reasignó o se canceló."
            : "No pudimos abrir la conversación. Revisá la señal."}
        </Text>
        <Text accessibilityRole="button" onPress={back} style={{ color: t.primary, textAlign: "center", fontWeight: "700" }}>
          Volver
        </Text>
      </View>
    );
  }
  const data = chat.data;
  return (
    <OrderChat
      title={data?.counterpart ?? "Cliente"}
      subtitle={data ? `Pedido ${data.orderCode}` : "Cargando…"}
      messages={data?.messages ?? []}
      open={data?.open ?? false}
      closedNote="El envío terminó y la conversación quedó cerrada."
      quickReplies={CHAT_QUICK_REPLIES.COURIER}
      emptyNote="Escribile al cliente si necesitás algo para entregar: el timbre, cómo llegar o que estás en la puerta."
      sending={send.isPending}
      error={send.error ? (send.error instanceof ApiError ? send.error.message : "No se pudo mandar. Revisá la señal.") : null}
      onSend={async (body) => {
        try {
          await send.mutateAsync(body);
          return true;
        } catch {
          return false;
        }
      }}
      onBack={back}
      offline={chat.isError}
      safety={
        data
          ? {
              blocked: data.blocked,
              onBlock: async (blocked) => {
                try {
                  queryClient.setQueryData(key, await unwrap(api.PUT("/v1/courier/deliveries/{deliveryId}/chat/block", { ...params, body: { blocked } })));
                  return true;
                } catch {
                  return false;
                }
              },
              onReport: async (reason, note) => {
                try {
                  const { error } = await api.POST("/v1/courier/deliveries/{deliveryId}/chat/report", { ...params, body: { reason, ...(note && { note }) } });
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
