import { CHAT_REPORT_NOTE_MAX, CHAT_REPORT_REASON_LABELS, type ChatReportReason } from "@pedilo/domain";
import { useState } from "react";
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/icon";
import { SheetInsets } from "@/components/sheet-insets";
import { Text, TextInput } from "@/components/text";
import { Button } from "@/components/ui";
import { useDesktop, webDialog } from "@/lib/screen-width";
import { font, radius, space, useTheme } from "@/lib/theme";

const REASONS = Object.entries(CHAT_REPORT_REASON_LABELS) as [ChatReportReason, string][];

export interface ChatSafety {
  /** Quién bloqueó la conversación: MINE = esta persona, y lo puede deshacer. */
  blocked: "MINE" | "OTHER" | null;
  /** `false` = no se pudo guardar. */
  onBlock: (blocked: boolean) => Promise<boolean>;
  onReport: (reason: ChatReportReason, note: string) => Promise<boolean>;
}

/**
 * Denunciar o bloquear a la otra parte del chat (ADR 0112; lo pide Google Play para el contenido
 * que escriben las personas). Denunciar no bloquea solo: al terminar, lo ofrece.
 */
export function ChatSafetySheet(props: { name: string; safety: ChatSafety; onClose: () => void }) {
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={props.onClose}>
      <SheetInsets>
        <SafetySteps {...props} />
      </SheetInsets>
    </Modal>
  );
}

function SafetySteps({ name, safety, onClose }: { name: string; safety: ChatSafety; onClose: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<"menu" | "report" | "block" | "sent">("menu");
  const [reason, setReason] = useState<ChatReportReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const go = (next: typeof step) => {
    setError(false);
    setStep(next);
  };
  const run = async (action: () => Promise<boolean>, done: () => void) => {
    if (busy) return;
    setBusy(true);
    setError(false);
    const ok = await action();
    setBusy(false);
    if (ok) done();
    else setError(true);
  };
  const block = (blocked: boolean) => void run(() => safety.onBlock(blocked), onClose);
  const mine = safety.blocked === "MINE";
  const desktop = useDesktop();

  return (
      <KeyboardAvoidingView style={[styles.root, desktop && { justifyContent: "center" }]} behavior="padding">
        <Pressable style={[StyleSheet.absoluteFill, styles.backdrop]} onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar" />
        <View style={[styles.sheet, webDialog, desktop && { borderRadius: radius.lg }, { backgroundColor: t.background, paddingBottom: insets.bottom }]} accessibilityViewIsModal>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" bounces={false}>
            {step === "menu" && (
              <>
                <Title text={name} />
                <Row icon="warning" label="Denunciar" detail="Voyya lee la conversación y toma medidas." onPress={() => go("report")} />
                <Row
                  icon="close"
                  label={mine ? "Desbloquear" : "Bloquear"}
                  detail={mine ? "Van a poder escribirse de nuevo." : "No van a poder escribirse más por chat."}
                  onPress={() => (mine ? block(false) : go("block"))}
                />
              </>
            )}

            {step === "report" && (
              <>
                <Title text="¿Qué pasó?" />
                <View accessibilityRole="radiogroup" style={{ gap: space.sm }}>
                  {REASONS.map(([value, label]) => {
                    const selected = reason === value;
                    return (
                      <Pressable
                        key={value}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: selected }}
                        onPress={() => setReason(value)}
                        style={[styles.reason, { backgroundColor: t.surface, borderColor: selected ? t.text : t.surface }]}
                      >
                        <Text style={{ color: t.text, fontSize: 16, flex: 1, fontWeight: selected ? "700" : "400" }}>{label}</Text>
                        {selected && <Icon name="check" size={18} color={t.text} />}
                      </Pressable>
                    );
                  })}
                </View>
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  placeholder="Contanos más (opcional)"
                  placeholderTextColor={t.muted}
                  multiline
                  maxLength={CHAT_REPORT_NOTE_MAX}
                  accessibilityLabel="Contanos más, opcional"
                  style={[styles.note, { backgroundColor: t.surface, color: t.text }]}
                />
                <Text style={{ color: t.muted, fontSize: 14 }}>{name} no se entera de que denunciaste.</Text>
                <Button
                  label={busy ? "Enviando…" : "Enviar denuncia"}
                  disabled={!reason || busy}
                  onPress={() => reason && void run(() => safety.onReport(reason, note.trim()), () => go("sent"))}
                />
              </>
            )}

            {step === "sent" && (
              <>
                <Title text="Recibimos tu denuncia" />
                <Text style={{ color: t.muted, fontSize: 16, lineHeight: 22 }}>
                  Vamos a leer la conversación. Si estás en peligro, llamá al 911.
                </Text>
                {!mine && <Button label={busy ? "Bloqueando…" : `Bloquear a ${name}`} disabled={busy} onPress={() => block(true)} />}
                <Button label="Listo" variant="outline" disabled={busy} onPress={onClose} />
              </>
            )}

            {step === "block" && (
              <>
                <Title text={`¿Bloquear a ${name}?`} />
                <Text style={{ color: t.muted, fontSize: 16, lineHeight: 22 }}>
                  No van a poder escribirse por chat, tampoco en otros pedidos. El pedido sigue igual y lo podés deshacer.
                </Text>
                <Button label={busy ? "Bloqueando…" : "Bloquear"} disabled={busy} onPress={() => block(true)} />
                <Button label="Cancelar" variant="outline" disabled={busy} onPress={onClose} />
              </>
            )}

            {error && (
              <Text style={{ color: t.danger, fontWeight: "600" }} accessibilityLiveRegion="assertive">
                No se pudo guardar. Revisá tu conexión y probá de nuevo.
              </Text>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
  );
}

function Title({ text }: { text: string }) {
  const t = useTheme();
  return (
    <Text style={[styles.title, { color: t.text }]} accessibilityRole="header">
      {text}
    </Text>
  );
}

function Row({ icon, label, detail, onPress }: { icon: "warning" | "close"; label: string; detail: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, { backgroundColor: t.surface, opacity: pressed ? 0.8 : 1 }]}>
      <Icon name={icon} size={20} color={t.text} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontSize: 16, fontWeight: "700" }}>{label}</Text>
        <Text style={{ color: t.muted, fontSize: 14 }}>{detail}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  backdrop: { backgroundColor: "rgba(0,0,0,0.35)" },
  sheet: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, maxHeight: "90%" },
  content: { padding: space.lg, gap: space.md },
  title: { fontFamily: font.display, fontSize: 22, fontWeight: "800" },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, borderRadius: radius.md, padding: space.md },
  reason: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 48, borderWidth: 1.5, borderRadius: radius.md, paddingHorizontal: space.md },
  note: { minHeight: 88, borderRadius: radius.md, padding: space.md, fontSize: 16, textAlignVertical: "top" },
});
