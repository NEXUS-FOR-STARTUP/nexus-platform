import { auth } from "../../../auth.js";
import type { Context } from "hono";
import { handleError, readJsonBody } from "../../../shared/infrastructure/http-helpers.js";
import { listAdminCasesUseCase } from "../application/list-admin-cases.usecase.js";
import { getAdminCaseDetailUseCase } from "../application/get-admin-case-detail.usecase.js";
import { acceptCaseUseCase } from "../application/accept-case.usecase.js";
import { rejectCaseUseCase } from "../application/reject-case.usecase.js";
import { adminAssignSupporterUseCase } from "../application/assign-supporter.usecase.js";
import { listAdminDocumentsUseCase } from "../application/list-admin-documents.usecase.js";
import { deleteAdminDocumentUseCase } from "../application/delete-admin-document.usecase.js";
import { listAdminPackagesUseCase } from "../application/list-admin-packages.usecase.js";
import { updatePackagePriceUseCase } from "../application/update-package-price.usecase.js";
import { updatePackageStatusUseCase } from "../application/update-package-status.usecase.js";
import {
  listDiscountCodesUseCase,
  createDiscountCodeUseCase,
  updateDiscountCodeUseCase,
} from "../application/discount-codes.usecase.js";
import { getAdminStatsUseCase } from "../application/get-admin-stats.usecase.js";
import { listServiceTypesUseCase, createServiceTypeUseCase, updateServiceTypeUseCase } from "../../packages/application/service-type.usecase.js";
import { setCurrentPricingUseCase, getPricingHistoryUseCase } from "../../packages/application/service-pricing.usecase.js";
import { createAdminUserUseCase } from "../application/create-admin-user.usecase.js";
import { listAdminUsersUseCase } from "../application/list-admin-users.usecase.js";
import { banUserUseCase } from "../application/ban-user.usecase.js";
import { unbanUserUseCase } from "../application/unban-user.usecase.js";
import { assignUserRoleUseCase } from "../application/assign-user-role.usecase.js";
import { setUserDevFlagUseCase } from "../application/set-user-dev-flag.usecase.js";
import { exportReportUseCase } from "../application/export/export-report.usecase.js";
import { auditLogger } from "../../../shared/infrastructure/audit-logger.js";
import { AdminExportQuerySchema } from "@repo/validation";
import { listAdminOrdersUseCase } from "../application/list-admin-orders.usecase.js";
import { getAdminOrderDetailUseCase } from "../application/get-admin-order-detail.usecase.js";


// ---------------------------------------------------------------------------
// Auth helper — admin-specific
// ---------------------------------------------------------------------------

/** Better Auth session shape, as returned for an authenticated admin. */
export type AdminSession = typeof auth.$Infer.Session;

export async function getAdminSession(c: Context) {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) {
    return { ok: false as const, error: "Chưa đăng nhập", status: 401 as const };
  }
  if (session.user.role !== "admin") {
    return { ok: false as const, error: "Không có quyền quản trị", status: 403 as const };
  }
  return { ok: true as const, session };
}

// ---------------------------------------------------------------------------
// GET /api/admin/orders — List orders with funding/reconciliation (read-only)
// ---------------------------------------------------------------------------

export async function listAdminOrdersHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }

  try {
    const result = await listAdminOrdersUseCase(c.req.query());
    return c.json(result);
  } catch (error: unknown) {
    return handleError(c, error);
  }
}

// ---------------------------------------------------------------------------
// GET /api/admin/orders/:id — Order detail: items, credits, funding lines, ledger
// ---------------------------------------------------------------------------

export async function getAdminOrderDetailHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }

  try {
    const result = await getAdminOrderDetailUseCase(c.req.param("id") || "");
    return c.json(result);
  } catch (error: unknown) {
    return handleError(c, error);
  }
}

// ---------------------------------------------------------------------------
// GET /api/admin/cases — List all cases with triage filter options
// ---------------------------------------------------------------------------

export async function listAdminCasesHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }

  try {
    const result = await listAdminCasesUseCase(c.req.query());
    return c.json(result);
  } catch (error: unknown) {
    return handleError(c, error);
  }
}

// ---------------------------------------------------------------------------
// GET /api/admin/cases/:id — Get details of case for triage
// ---------------------------------------------------------------------------

export async function getAdminCaseDetailHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }

  const caseId = c.req.param("id") || "";

  try {
    const result = await getAdminCaseDetailUseCase(caseId);
    return c.json(result);
  } catch (error: any) {
    return handleError(c, error);
  }
}

// ---------------------------------------------------------------------------
// POST /api/admin/cases/:id/accept — Approve case, transition status
// ---------------------------------------------------------------------------

export async function acceptCaseHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }
  const session = authResult.session;
  const caseId = c.req.param("id") || "";

  try {
    const result = await acceptCaseUseCase(session.user.id, caseId);
    return c.json(result);
  } catch (error: any) {
    return handleError(c, error);
  }
}

// ---------------------------------------------------------------------------
// POST /api/admin/cases/:id/reject — Reject case with a reason
// ---------------------------------------------------------------------------

export async function rejectCaseHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }
  const session = authResult.session;
  const caseId = c.req.param("id") || "";

  try {
    const body = await readJsonBody(c) as { reason?: string };
    const reason = body?.reason || "";
    const result = await rejectCaseUseCase(session.user.id, caseId, reason);
    return c.json(result);
  } catch (error: any) {
    return handleError(c, error);
  }
}

// ---------------------------------------------------------------------------
// POST /api/admin/cases/:id/assign — Assign supporter to case
// ---------------------------------------------------------------------------

export async function adminAssignSupporterHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }
  const session = authResult.session;
  const caseId = c.req.param("id") || "";

  try {
    const body = await readJsonBody(c) as { supporter_id?: string };
    const supporter_id = body?.supporter_id || "";
    const result = await adminAssignSupporterUseCase(session.user.id, caseId, supporter_id);
    return c.json(result);
  } catch (error: any) {
    return handleError(c, error);
  }
}

// ---------------------------------------------------------------------------
// GET /api/admin/documents — List all document records
// ---------------------------------------------------------------------------

export async function listAdminDocumentsHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }

  try {
    const result = await listAdminDocumentsUseCase();
    return c.json(result);
  } catch (error: any) {
    return handleError(c, error);
  }
}

// ---------------------------------------------------------------------------
// DELETE /api/admin/documents/:id — Delete document record
// ---------------------------------------------------------------------------

export async function deleteAdminDocumentHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }

  const documentId = c.req.param("id") || "";

  try {
    const result = await deleteAdminDocumentUseCase(authResult.session.user.id, documentId);
    return c.json(result);
  } catch (error: any) {
    return handleError(c, error);
  }
}

// ---------------------------------------------------------------------------
// GET /api/admin/packages — List all service packages for admin
// ---------------------------------------------------------------------------

export async function listAdminPackagesHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }

  try {
    const packages = await listAdminPackagesUseCase();
    return c.json(packages);
  } catch (error: any) {
    return handleError(c, error);
  }
}

// ---------------------------------------------------------------------------
// PUT /api/admin/packages/:id/price — Update service package price
// ---------------------------------------------------------------------------

export async function updatePackagePriceHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }

  const packageId = c.req.param("id") || "";
  const adminId = authResult.session.user.id;

  try {
    const body = await readJsonBody(c) as { price?: number };
    const price = body?.price;
    if (price === undefined) {
      return c.json({ code: "BAD_REQUEST", message: "Thiếu giá tiền" }, 400);
    }

    const result = await updatePackagePriceUseCase(packageId, price, adminId);
    return c.json({ ok: true, data: result });
  } catch (error: any) {
    return handleError(c, error);
  }
}

// ---------------------------------------------------------------------------
// PUT /api/admin/packages/:id/status — Update service package status
// ---------------------------------------------------------------------------

export async function updatePackageStatusHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }

  const packageId = c.req.param("id") || "";
  const adminId = authResult.session.user.id;

  try {
    const body = await readJsonBody(c) as { is_active?: boolean };
    if (typeof body?.is_active !== "boolean") {
      return c.json({ code: "BAD_REQUEST", message: "Thiếu trạng thái kích hoạt" }, 400);
    }

    const result = await updatePackageStatusUseCase(packageId, body.is_active, adminId);
    return c.json({ ok: true, data: result });
  } catch (error: any) {
    return handleError(c, error);
  }
}

// ---------------------------------------------------------------------------
// GET /api/admin/stats — Aggregate admin statistics
// ---------------------------------------------------------------------------

export async function getAdminStatsHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }

  try {
    const period = c.req.query("period") || "30d";
    const offset = c.req.query("offset") || "0";
    const stats = await getAdminStatsUseCase(period, offset);
    return c.json(stats);
  } catch (error: any) {
    return handleError(c, error);
  }
}

export async function listServiceTypesHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }
  try {
    const types = await listServiceTypesUseCase();
    return c.json({ types });
  } catch (error: any) {
    return handleError(c, error);
  }
}

export async function createServiceTypeHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }
  try {
    const data = await c.req.json();
    const type = await createServiceTypeUseCase(data);
    return c.json(type, 201);
  } catch (error: any) {
    return handleError(c, error);
  }
}

export async function updateServiceTypeHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }
  try {
    const id = c.req.param('id');
    const data = await c.req.json();
    const type = await updateServiceTypeUseCase(id!, data);
    return c.json(type);
  } catch (error: any) {
    return handleError(c, error);
  }
}

export async function getPricingHistoryHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }
  try {
    const history = await getPricingHistoryUseCase(c.req.param('id')!);
    return c.json({ history });
  } catch (error: any) {
    return handleError(c, error);
  }
}

export async function setPricingHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }
  try {
    const { price } = await c.req.json();
    const pricing = await setCurrentPricingUseCase(c.req.param('id')!, price, authResult.session.user.id);
    return c.json(pricing, 201);
  } catch (error: any) {
    return handleError(c, error);
  }
}

// ---------------------------------------------------------------------------
// GET /api/admin/users — List users with search, filter, pagination
// ---------------------------------------------------------------------------

export async function listAdminUsersHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }

  try {
    const query = c.req.query();
    const result = await listAdminUsersUseCase(query);
    return c.json(result);
  } catch (error: any) {
    return handleError(c, error);
  }
}

// ---------------------------------------------------------------------------
// POST /api/admin/users — Create user account + send welcome email
// ---------------------------------------------------------------------------

export async function createAdminUserHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }

  try {
    const { email, name, role } = await c.req.json();

    if (!email || !name) {
      return c.json({ code: "MISSING_FIELDS", message: "Email và họ tên là bắt buộc" }, 400);
    }

    const result = await createAdminUserUseCase(email, name, role, c.req.raw.headers);
    return c.json(result, 201);
  } catch (error: any) {
    if (error?.status === 400 || error?.status === 409) {
      return c.json({ code: "CREATE_USER_FAILED", message: error?.message || "Không thể tạo tài khoản" }, error.status);
    }
    return handleError(c, error);
  }
}

// ---------------------------------------------------------------------------
// POST /api/admin/users/:id/ban — Ban user + revoke sessions + send email
// ---------------------------------------------------------------------------

export async function banUserHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }

  const userId = c.req.param("id")!;

  try {
    const { ban_reason } = await c.req.json();
    const result = await banUserUseCase(userId, ban_reason);
    return c.json(result);
  } catch (error: any) {
    return handleError(c, error);
  }
}

// ---------------------------------------------------------------------------
// POST /api/admin/users/:id/unban — Unban user + send email notification
// ---------------------------------------------------------------------------

export async function unbanUserHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }

  const userId = c.req.param("id")!;

  try {
    const result = await unbanUserUseCase(userId);
    return c.json(result);
  } catch (error: any) {
    return handleError(c, error);
  }
}

// ---------------------------------------------------------------------------
// PATCH /api/admin/users/:id/role — Assign role (user | supporter | admin)
// ---------------------------------------------------------------------------

export async function assignUserRoleHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }

  const userId = c.req.param("id")!;

  try {
    const body = (await readJsonBody(c)) as { role?: string } | null;
    if (!body?.role) {
      return c.json({ code: "MISSING_ROLE", message: "Vui lòng cung cấp vai trò cần gán" }, 400);
    }

    const result = await assignUserRoleUseCase(authResult.session.user.id, userId, body.role);
    return c.json(result);
  } catch (error: any) {
    return handleError(c, error);
  }
}

export async function setUserDevFlagHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }

  const userId = c.req.param("id")!;

  try {
    const body = (await readJsonBody(c)) as { is_dev?: unknown } | null;
    if (typeof body?.is_dev !== "boolean") {
      return c.json({ code: "INVALID_IS_DEV", message: "is_dev phải là boolean" }, 400);
    }

    const result = await setUserDevFlagUseCase(authResult.session.user.id, userId, body.is_dev);
    return c.json(result);
  } catch (error: unknown) {
    return handleError(c, error);
  }
}

export async function exportAdminDataHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }

  try {
    const startedAt = Date.now();
    const parsed = AdminExportQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message ?? "Query không hợp lệ" }, 400);
    }
    const file = await exportReportUseCase(parsed.data);
    auditLogger.log({
      operation: "admin.export",
      actor_id: authResult.session.user.id,
      actor_role: authResult.session.user.role ?? "admin",
      resource_type: "admin_export",
      action: parsed.data.resource,
      metadata: {
        preset: parsed.data.preset ?? "this_month",
        from: parsed.data.from,
        to: parsed.data.to,
        sections: parsed.data.sections ?? "all",
        include_dev: parsed.data.include_dev === "true",
        bytes: file.body.length,
      },
      duration_ms: Date.now() - startedAt,
    });
    // Buffer's ArrayBufferLike generic does not satisfy Hono's BodyInit under TS 5.9.
    const body = file.body as Uint8Array<ArrayBuffer>;
    return c.body(body, 200, {
      "Content-Type": file.contentType,
      "Content-Disposition": `attachment; filename="${file.filename}"`,
      "Cache-Control": "no-store, private",
    });
  } catch (error: unknown) {
    return handleError(c, error);
  }
}



// ---------------------------------------------------------------------------
// /api/admin/discount-codes — list / create / update (no delete: keeps history)
// ---------------------------------------------------------------------------

export async function listDiscountCodesHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }

  try {
    return c.json({ ok: true, data: await listDiscountCodesUseCase({ scope: c.req.query("scope"), status: c.req.query("status") }) });
  } catch (error: unknown) {
    return handleError(c, error);
  }
}

export async function createDiscountCodeHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }

  try {
    const result = await createDiscountCodeUseCase(authResult.session.user.id, await readJsonBody(c));
    return c.json({ ok: true, data: result }, 201);
  } catch (error: unknown) {
    return handleError(c, error);
  }
}

export async function updateDiscountCodeHandler(c: Context) {
  const authResult = await getAdminSession(c);
  if (!authResult.ok) {
    return c.json({ code: "FORBIDDEN", message: authResult.error }, authResult.status);
  }

  try {
    const result = await updateDiscountCodeUseCase(
      authResult.session.user.id,
      c.req.param("id") || "",
      await readJsonBody(c),
    );
    return c.json({ ok: true, data: result });
  } catch (error: unknown) {
    return handleError(c, error);
  }
}
