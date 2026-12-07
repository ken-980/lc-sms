import {
  redirect,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from "react-router";
import { requisitionsApi } from "@/api/requisition.api";

/** Loader for `/department/requisitions` (Staff "My Requisitions") */
export async function myRequisitionsLoader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const status = url.searchParams.get("status") ?? undefined;
  const response = await requisitionsApi.listRequisitions("mine", status);
  return { requisitions: response.data };
}

/** Loader for `/department/requisitions/approvals` (Department Head Queue) */
export async function departmentApprovalsLoader({
  request,
}: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const status = url.searchParams.get("status") ?? undefined;
  const response = await requisitionsApi.listRequisitions("approvals", status);
  return { requisitions: response.data };
}

/** Loader for `/department/requisitions/:id` (Detail + Wizard Edit Mode) */
export async function requisitionDetailLoader({ params }: LoaderFunctionArgs) {
  if (!params.id) throw new Response("Missing ID", { status: 400 });
  const response = await requisitionsApi.getRequisition(params.id);
  return { requisition: response.data };
}

/** Action for `/department/requisitions/new` (Wizard Draft Creation & Optional Immediate Submit) */
export async function createRequisitionAction({ request }: ActionFunctionArgs) {
  const payload = await request.json();
  const { intent, password, otp, ...draftData } = payload;

  const created = await requisitionsApi.createDraft(draftData);
  const reqId = created.data.id;

  if (intent === "submit") {
    if (password) {
      await requisitionsApi.reauthenticate({ password, otp });
    }
    await requisitionsApi.submitRequisition(reqId);
  }

  return redirect(`/department/requisitions/${reqId}`);
}

/** Multi-intent Action for `/department/requisitions/:id` (Edit, Submit, Approve, Return, Reject, Post, Recall, Collect) */
export async function requisitionDetailAction({
  request,
  params,
}: ActionFunctionArgs) {
  const id = params.id!;
  const payload = await request.json();
  const { intent } = payload;

  try {
    switch (intent) {
      case "update-draft":
        if (payload.header)
          await requisitionsApi.updateHeader(id, payload.header);
        if (payload.items) await requisitionsApi.updateItems(id, payload.items);
        return { ok: true, intent };

      case "discard":
        await requisitionsApi.discardDraft(id);
        return redirect("/department/requisitions");

      case "copy": {
        const copied = await requisitionsApi.copyRequisition(id);
        return redirect(`/department/requisitions/${copied.data.id}`);
      }

      case "submit":
        if (payload.password) {
          await requisitionsApi.reauthenticate({
            password: payload.password,
            otp: payload.otp,
          });
        }
        await requisitionsApi.submitRequisition(id);
        return { ok: true, intent };

      case "approve":
        if (payload.password) {
          await requisitionsApi.reauthenticate({
            password: payload.password,
            otp: payload.otp,
          });
        }
        await requisitionsApi.approveRequisition(id);
        return { ok: true, intent };

      case "return":
        await requisitionsApi.returnRequisition(id, payload.note);
        return { ok: true, intent };

      case "reject":
        await requisitionsApi.rejectRequisition(id, payload.note);
        return { ok: true, intent };

      case "post-to-store":
        await requisitionsApi.postToStore(id);
        return { ok: true, intent };

      case "recall":
        await requisitionsApi.recallRequisition(id, payload.note);
        return { ok: true, intent };

      case "confirm-collection":
        if (payload.password) {
          await requisitionsApi.reauthenticate({
            password: payload.password,
            otp: payload.otp,
          });
        }
        await requisitionsApi.confirmCollection(id);
        return { ok: true, intent };

      case "confirm-on-behalf":
        await requisitionsApi.confirmCollectionOnBehalf(id, payload.note);
        return { ok: true, intent };

      case "report-problem":
        await requisitionsApi.reportProblem(id, payload.note);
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
      error: errorResponse?.data?.error?.message ?? "Action failed",
    };
  }
}
