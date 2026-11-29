import { AppError } from "../../../shared/domain/app-error.js";
import { prisma } from "../../../db.js";
import { auditLogger } from "../../../shared/infrastructure/audit-logger.js";
import logger from "../../../shared/infrastructure/logger.js";
import { invalidateAdminStatsCache } from "./get-admin-stats.usecase.js";

export async function setUserDevFlagUseCase(
  adminId: string,
  targetUserId: string,
  isDev: boolean,
) {
  const targetUser = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      is_dev: true,
    },
  });

  if (!targetUser) {
    throw new AppError(404, "NOT_FOUND", "Không tìm thấy người dùng");
  }

  if (targetUser.role?.toLowerCase() === "system" || targetUser.email === "system@nexus.internal") {
    throw new AppError(403, "FORBIDDEN", "Không thể đánh dấu tài khoản hệ thống là tài khoản dev");
  }

  if (targetUser.is_dev === isDev) {
    return {
      success: true,
      user: {
        id: targetUser.id,
        name: targetUser.name,
        email: targetUser.email,
        is_dev: targetUser.is_dev,
      },
    };
  }

  const updatedUser = await prisma.user.update({
    where: { id: targetUserId },
    data: {
      is_dev: isDev,
      updated_at: new Date(),
    },
    select: {
      id: true,
      name: true,
      email: true,
      is_dev: true,
    },
  });

  auditLogger.log({
    operation: "admin.set_user_dev_flag",
    actor_id: adminId,
    actor_role: "admin",
    resource_type: "user",
    resource_id: targetUserId,
    action: "update",
    old_state: { is_dev: targetUser.is_dev },
    new_state: { is_dev: updatedUser.is_dev },
    metadata: {
      target_email: targetUser.email,
      target_name: targetUser.name,
    },
  });

  logger.info(
    { adminId, targetUserId, isDev },
    "Admin updated user dev flag successfully",
  );

  await invalidateAdminStatsCache();

  return {
    success: true,
    user: updatedUser,
  };
}
