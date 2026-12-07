import {
  redirect,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from "react-router";
import { requisitionsApi, storesApi } from "@/api/requisition.api";

/** Loader for `/stores/queue` (Incoming Posted Requisitions) */
export async function storesQueueLoader() {
  const response = await storesApi.getQueue();
  return { queue: response.data };
}

/** Action for `/stores/queue` (Start Processing -> Creates SIV & Redirects to SIV Editor) */
export async function storesQueueAction({ request }: ActionFunctionArgs) {
  const { requisitionId } = await request.json();
  const response = await storesApi.startProcessing(requisitionId);
  return redirect(`/stores/sivs/${response.data.id}`);
}

/** Loader for `/stores/sivs` (Station SIV List & Countersignature Queue) */
export async function stationSivsLoader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const status = url.searchParams.get("status") ?? undefined;
  const response = await storesApi.listSivs(status);
  return { sivs: response.data };
}

/** Loader for `/stores/sivs/:id` (SIV Line-Item Processing & Issuance Screen) */
export async function sivDetailLoader({ params }: LoaderFunctionArgs) {
  if (!params.id) throw new Response("Missing SIV ID", { status: 400 });
  const response = await storesApi.getSiv(params.id);
  return { siv: response.data };
}

/** Action for `/stores/sivs/:id` (Save Line Decision, Submit SIV, or Countersign & Issue) */
export async function sivDetailAction({ request, params }: ActionFunctionArgs) {
  const sivId = params.id!;
  const payload = await request.json();
  const { intent } = payload;

  try {
    switch (intent) {
      case "update-line":
        await storesApi.updateSivLine(payload.sivItemId, {
          quantityIssued: Number(payload.quantityIssued),
          shortfallReason: payload.shortfallReason || undefined,
          notes: payload.notes || undefined,
        });
        return { ok: true, intent };

      case "submit-siv": {
        if (payload.password) {
          await requisitionsApi.reauthenticate({
            password: payload.password,
            otp: payload.otp,
          });
        }
        const submitRes = await storesApi.submitSiv(sivId);
        return { ok: true, intent, result: submitRes.data };
      }

      case "countersign-siv":
        if (payload.password) {
          await requisitionsApi.reauthenticate({
            password: payload.password,
            otp: payload.otp,
          });
        }
        await storesApi.countersignSiv(sivId);
        return { ok: true, intent };

      default:
        return { ok: false, error: `Unknown intent: ${intent}` };
    }
  } catch (err: unknown) {
    const errorResponse =
      err && typeof err === "object" && "response" in err
        ? (err.response as
            | {
                data?: {
                  error?: { code?: string; message?: string };
                };
              }
            | undefined)
        : undefined;

    return {
      ok: false,
      code: errorResponse?.data?.error?.code ?? "ERROR",
      error: errorResponse?.data?.error?.message ?? "Stores action failed",
    };
  }
}
