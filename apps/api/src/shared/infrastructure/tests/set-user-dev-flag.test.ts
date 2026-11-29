import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { setUserDevFlagUseCase } from "../../../modules/admin/application/set-user-dev-flag.usecase.js";
import { prisma } from "../../../db.js";
import { AppError } from "../../../shared/domain/app-error.js";

describe("setUserDevFlagUseCase", () => {
  const originalFindUnique = prisma.user.findUnique;
  const originalUpdate = prisma.user.update;
  const originalNodeEnv = process.env.NODE_ENV;

  before(() => {
    process.env.NODE_ENV = "test";
  });

  after(() => {
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  test("rejects a missing user", async () => {
    prisma.user.findUnique = (async () => null) as unknown as typeof prisma.user.findUnique;

    try {
      await assert.rejects(
        () => setUserDevFlagUseCase("admin-1", "missing-user", true),
        (error: unknown) => {
          assert.ok(error instanceof AppError);
          assert.equal(error.status, 404);
          assert.equal(error.code, "NOT_FOUND");
          return true;
        },
      );
    } finally {
      prisma.user.findUnique = originalFindUnique;
    }
  });

  test("rejects the system account", async () => {
    prisma.user.findUnique = (async () => ({
      id: "system-1",
      name: "System",
      email: "system@nexus.internal",
      role: "system",
      is_dev: false,
    })) as unknown as typeof prisma.user.findUnique;

    try {
      await assert.rejects(
        () => setUserDevFlagUseCase("admin-1", "system-1", true),
        (error: unknown) => {
          assert.ok(error instanceof AppError);
          assert.equal(error.status, 403);
          assert.equal(error.code, "FORBIDDEN");
          return true;
        },
      );
    } finally {
      prisma.user.findUnique = originalFindUnique;
    }
  });

  test("updates the dev flag and returns the user", async () => {
    let updateData: { is_dev?: boolean } | undefined;

    prisma.user.findUnique = (async () => ({
      id: "user-1",
      name: "Dev User",
      email: "dev@nexus.test",
      role: "user",
      is_dev: false,
    })) as unknown as typeof prisma.user.findUnique;

    prisma.user.update = (async ({ data }: { data: { is_dev?: boolean } }) => {
      updateData = data;
      return {
        id: "user-1",
        name: "Dev User",
        email: "dev@nexus.test",
        is_dev: data.is_dev,
      };
    }) as unknown as typeof prisma.user.update;

    try {
      const result = await setUserDevFlagUseCase("admin-1", "user-1", true);
      assert.equal(updateData?.is_dev, true);
      assert.equal(result.success, true);
      assert.equal(result.user.is_dev, true);
    } finally {
      prisma.user.findUnique = originalFindUnique;
      prisma.user.update = originalUpdate;
    }
  });
});
