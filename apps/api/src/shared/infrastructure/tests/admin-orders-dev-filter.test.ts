import { test } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../../../db.js";
import { findAdminOrders } from "../../../modules/admin/infrastructure/admin-order.repository.js";

type OrderListArgs = {
  where?: { user?: unknown };
  select?: { user?: { select?: Record<string, boolean> } };
};

test("findAdminOrders excludes dev accounts by default", async () => {
  const original = prisma.order.findMany;
  const calls: OrderListArgs[] = [];

  prisma.order.findMany = (async (args: OrderListArgs) => {
    calls.push(args);
    return [];
  }) as unknown as typeof prisma.order.findMany;

  try {
    await findAdminOrders({});
    assert.deepEqual(calls[0]?.where?.user, { is_dev: false });
    assert.equal(calls[0]?.select?.user?.select?.is_dev, true);

    await findAdminOrders({ includeDev: true });
    assert.equal(calls[1]?.where?.user, undefined);
  } finally {
    prisma.order.findMany = original;
  }
});
