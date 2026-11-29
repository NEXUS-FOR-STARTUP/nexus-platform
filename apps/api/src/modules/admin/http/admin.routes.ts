import { Hono } from "hono";
import {
  listAdminCasesHandler,
  getAdminCaseDetailHandler,
  acceptCaseHandler,
  rejectCaseHandler,
  adminAssignSupporterHandler,
  listAdminDocumentsHandler,
  deleteAdminDocumentHandler,
  listAdminPackagesHandler,
  updatePackagePriceHandler,
  updatePackageStatusHandler,
  getAdminStatsHandler,
  listServiceTypesHandler,
  createServiceTypeHandler,
  updateServiceTypeHandler,
  getPricingHistoryHandler,
  setPricingHandler,
  listAdminUsersHandler,
  createAdminUserHandler,
  banUserHandler,
  unbanUserHandler,
  assignUserRoleHandler,
  setUserDevFlagHandler,
  exportAdminDataHandler,
  listAdminOrdersHandler,
  getAdminOrderDetailHandler,
  listDiscountCodesHandler,
  createDiscountCodeHandler,
  updateDiscountCodeHandler,
} from "./admin.controller.js";
import {
  getAdminWorkerStatsHandler,
  listAdminWorkerJobsHandler,
  getAdminWorkerJobDetailHandler,
  getAdminWorkerJobLogsHandler,
  retryAdminWorkerJobHandler,
  healStuckAdminWorkerJobHandler,
  cancelAdminWorkerJobHandler,
} from "./admin-workers.controller.js";

import { newsAdminRouter } from "../../news/http/news-admin.routes.js";
import { receivablesAdminRouter } from "../../receivables/http/receivables.routes.js";

export const adminRouter = new Hono();

adminRouter.get("/exports", exportAdminDataHandler);

adminRouter.get("/orders", listAdminOrdersHandler);
adminRouter.get("/orders/:id", getAdminOrderDetailHandler);

adminRouter.get("/cases", listAdminCasesHandler);
adminRouter.get("/cases/:id", getAdminCaseDetailHandler);
adminRouter.post("/cases/:id/accept", acceptCaseHandler);
adminRouter.post("/cases/:id/reject", rejectCaseHandler);
adminRouter.post("/cases/:id/assign", adminAssignSupporterHandler);

adminRouter.get("/documents", listAdminDocumentsHandler);
adminRouter.delete("/documents/:id", deleteAdminDocumentHandler);

adminRouter.get("/stats", getAdminStatsHandler);

adminRouter.get("/packages", listAdminPackagesHandler);
adminRouter.put("/packages/:id/price", updatePackagePriceHandler);
adminRouter.put("/packages/:id/status", updatePackageStatusHandler);

adminRouter.get("/service-types", listServiceTypesHandler);
adminRouter.post("/service-types", createServiceTypeHandler);
adminRouter.patch("/service-types/:id", updateServiceTypeHandler);

adminRouter.get("/packages/:id/pricing", getPricingHistoryHandler);
adminRouter.post("/packages/:id/pricing", setPricingHandler);

adminRouter.get("/discount-codes", listDiscountCodesHandler);
adminRouter.post("/discount-codes", createDiscountCodeHandler);
adminRouter.patch("/discount-codes/:id", updateDiscountCodeHandler);

adminRouter.get("/users", listAdminUsersHandler);
adminRouter.post("/users", createAdminUserHandler);
adminRouter.post("/users/:id/ban", banUserHandler);
adminRouter.post("/users/:id/unban", unbanUserHandler);
adminRouter.patch("/users/:id/role", assignUserRoleHandler);
adminRouter.patch("/users/:id/dev", setUserDevFlagHandler);

// Worker & Queue Monitoring
adminRouter.get("/workers/stats", getAdminWorkerStatsHandler);
adminRouter.get("/workers/jobs", listAdminWorkerJobsHandler);
adminRouter.get("/workers/jobs/:id", getAdminWorkerJobDetailHandler);
adminRouter.get("/workers/jobs/:id/logs", getAdminWorkerJobLogsHandler);
adminRouter.post("/workers/jobs/:id/retry", retryAdminWorkerJobHandler);
adminRouter.post("/workers/jobs/:id/heal-stuck", healStuckAdminWorkerJobHandler);
adminRouter.post("/workers/jobs/:id/cancel", cancelAdminWorkerJobHandler);

// News Management
adminRouter.route("/news", newsAdminRouter);

// Pay-later receivables
adminRouter.route("/receivables", receivablesAdminRouter);
