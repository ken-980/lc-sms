import { toast } from "@/components/ui/toast";

export interface NotifyAction {
  label: string;
  onClick: () => void;
  /** Automatically dismisses the toast when clicked (defaults to true) */
  closeOnClick?: boolean;
}

export interface NotifyOptions {
  title: string;
  description?: string;
  timeout?: number;
  action?: NotifyAction;
}

type ToastType = "success" | "error" | "warning" | "info" | "default";

function triggerToast(type: ToastType, options: NotifyOptions) {
  const { title, description, timeout, action } = options;

  const id = toast.add({
    type: type === "default" ? undefined : type,
    title,
    description,
    timeout,
    actionProps: action
      ? {
          children: action.label,
          onClick() {
            action.onClick();
            if (action.closeOnClick !== false) {
              toast.close(id);
            }
          },
        }
      : undefined,
  });

  return id;
}

export const notify = {
  show: (options: NotifyOptions) => triggerToast("default", options),
  success: (options: NotifyOptions) => triggerToast("success", options),
  error: (options: NotifyOptions) => triggerToast("error", options),
  warning: (options: NotifyOptions) => triggerToast("warning", options),
  info: (options: NotifyOptions) => triggerToast("info", options),
  close: (id: string) => toast.close(id),
  promise: toast.promise,
};
