import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { IconButton } from "./IconButton";

export interface ToastMessage {
  id: number;
  text: string;
  type: "info" | "error";
}

export function Toasts({
  messages,
  onDismiss,
}: {
  messages: ToastMessage[];
  onDismiss: (id: number) => void;
}) {
  return (
    <div className="toasts" aria-live="polite">
      <AnimatePresence>
        {messages.map((message) => (
          <motion.div
            className={`toast toast-${message.type}`}
            key={message.id}
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 20 }}
            layout
          >
            {message.type === "error" ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
            <span>{message.text}</span>
            <IconButton label="Скрыть уведомление" onClick={() => onDismiss(message.id)}>
              <X size={15} />
            </IconButton>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
