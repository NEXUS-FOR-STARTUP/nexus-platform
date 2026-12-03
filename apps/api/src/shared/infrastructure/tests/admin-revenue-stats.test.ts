import { test } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../../../db.js";
import { getAdminStatsUseCase } from "../../../modules/admin/application/get-admin-stats.usecase.js";

test("admin stats revenue uses paid orders, not legacy payments", async () => {
  const client = prisma as unknown as {
    case: { count: (...args: unknown[]) => Promise<number>; groupBy: (...args: unknown[]) => Promise<unknown[]>; findMany: (...args: unknown[]) => Promise<unknown[]> };
    user: { findMany: (...args: unknown[]) => Promise<unknown[]>; count: (...args: unknown[]) => Promise<number> };
    order: {
      aggregate: (...args: unknown[]) => Promise<unknown>;
      findMany: (...args: unknown[]) => Promise<unknown[]>;
    };
    payment: { aggregate: (...args: unknown[]) => Promise<unknown>; findMany: (...args: unknown[]) => Promise<unknown[]> };
    $queryRaw: (...args: unknown[]) => Promise<unknown>;
  };

  const original = {
    caseCount: client.case.count,
    caseGroupBy: client.case.groupBy,
    caseFindMany: client.case.findMany,
    userFindMany: client.user.findMany,
    userCount: client.user.count,
    orderAggregate: client.order.aggregate,
    orderFindMany: client.order.findMany,
    paymentAggregate: client.payment.aggregate,
    paymentFindMany: client.payment.findMany,
    queryRaw: client.$queryRaw,
  };
  const paidAmount = 39000;
  const paidOrderDate = new Date();
  const oldPaidOrderDate = new Date(paidOrderDate.getTime() - 10 * 24 * 60 * 60 * 1000);
  const orderRows = [
    { status: "paid", total_amount: paidAmount, created_at: paidOrderDate },
    { status: "paid", total_amount: 500000, created_at: oldPaidOrderDate },
    { status: "pending", total_amount: 100000, created_at: paidOrderDate },
    { status: "refunded", total_amount: 200000, created_at: paidOrderDate },
  ];
  client.case.count = async (args: unknown) => {
    const query = args as { where?: { owner?: { is_dev?: boolean } } };
    assert.equal(query.where?.owner?.is_dev, false);
    return 0;
  };
  client.case.groupBy = async (args: unknown) => {
    const query = args as { by?: string[]; where?: { owner?: { is_dev?: boolean } } };
    assert.equal(query.where?.owner?.is_dev, false);
    if (query.by?.includes("package_id")) return [];
    return [];
  };
  client.case.findMany = async () => [];
  client.user.findMany = async () => [];
  client.user.count = async (args: unknown) => {
    const query = args as { where?: { role?: { not?: string }; is_dev?: boolean } };
    assert.equal(query.where?.role?.not, "system");
    assert.equal(query.where?.is_dev, false);
    return 0;
  };
  client.order.aggregate = async (args: unknown) => {
    const query = args as {
      where?: { status?: string; user?: { is_dev?: boolean } };
      _sum?: { total_amount?: boolean };
    };
    assert.equal(query.where?.status, "paid");
    assert.equal(query.where?.user?.is_dev, false);
    assert.equal(query._sum?.total_amount, true);
    return {
      _sum: {
        total_amount: orderRows
          .filter((order) => order.status === "paid")
          .reduce((sum, order) => sum + order.total_amount, 0),
      },
    };
  };
  client.order.findMany = async (args: unknown) => {
    const query = args as { where?: { status?: string; created_at?: { gte?: Date } }; select?: Record<string, boolean> };
    assert.equal(query.where?.status, "paid");
    assert.ok(query.where?.created_at?.gte instanceof Date);
    assert.equal(query.select?.total_amount, true);
    assert.equal(query.select?.created_at, true);
    const earliestDate = query.where?.created_at?.gte;
    return orderRows.filter(
      (order) => order.status === "paid" && (!earliestDate || order.created_at >= earliestDate),
    );
  };
  client.payment.aggregate = async () => {
    throw new Error("legacy payments must not be queried");
  };
  client.payment.findMany = async () => {
    throw new Error("legacy payments must not be queried");
  };
  client.$queryRaw = async (...args: any[]) => {
    const strings = args[0];
    const text = Array.isArray(strings) ? strings.join(" ") : String(strings?.strings ? strings.strings.join(" ") : strings);
    if (text.includes("order_items")) {
      assert.match(text, /o\.status = 'paid'/);
      assert.match(text, /NOT EXISTS\s*\(\s*SELECT 1 FROM receivables/i);
      assert.match(text, /u\.is_dev\s*=\s*TRUE/i);
      return [];
    }
    if (text.includes("orders o")) {
      assert.match(text, /NOT EXISTS\s*\(\s*SELECT 1 FROM users u/i);
      assert.match(text, /u\.is_dev\s*=\s*TRUE/i);
      const buckets: Array<{ label: string; ord: number; startDate: Date; endDate: Date }> = [];
      const now = new Date();
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const startDate = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
        const endDate = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
        const dayStr = String(d.getDate()).padStart(2, "0");
        const monthStr = String(d.getMonth() + 1).padStart(2, "0");
        buckets.push({
          label: `${dayStr}/${monthStr}`,
          ord: 6 - i,
          startDate,
          endDate,
        });
      }

      return buckets.map((b) => {
        const matchingOrders = orderRows.filter(
          (o) =>
            o.status === "paid" &&
            o.created_at >= b.startDate &&
            o.created_at <= b.endDate
        );
        const revenue = matchingOrders.reduce((sum, o) => sum + o.total_amount, 0);
        const transactions = matchingOrders.length;
        return { label: b.label, ord: b.ord, revenue, transactions };
      });
    }
    if (text.includes("cases c")) {
      assert.match(text, /c\.owner_auth_user_id/);
      assert.match(text, /u\.is_dev\s*=\s*TRUE/i);
      const now = new Date();
      const buckets: Array<{ label: string; ord: number; free: number; paid: number }> = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const dayStr = String(d.getDate()).padStart(2, "0");
        const monthStr = String(d.getMonth() + 1).padStart(2, "0");
        buckets.push({
          label: `${dayStr}/${monthStr}`,
          ord: 6 - i,
          free: 0,
          paid: 0,
        });
      }
      return buckets;
    }
    if (text.includes("users u") && text.includes("registrations")) {
      assert.match(text, /u\.is_dev\s*=\s*FALSE/i);
      assert.match(text, /u\.role\s*<>\s*'system'/i);
      const now = new Date();
      const buckets: Array<{ label: string; ord: number; registrations: number }> = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const dayStr = String(d.getDate()).padStart(2, "0");
        const monthStr = String(d.getMonth() + 1).padStart(2, "0");
        buckets.push({
          label: `${dayStr}/${monthStr}`,
          ord: 6 - i,
          registrations: 0,
        });
      }
      return buckets;
    }
    return [];
  };

  try {
    const result = await getAdminStatsUseCase("7d");
    assert.equal(result.totalRevenue, paidAmount + 500000);
    assert.equal(result.revenueTrend.length, 7);
    assert.equal(result.revenueTrend.reduce((sum, point) => sum + point.revenue, 0), paidAmount);
    assert.equal(result.revenueTrend.reduce((sum, point) => sum + point.transactions, 0), 1);
    assert.equal(result.revenueTrend.filter((point) => point.revenue === 0).length, 6);
    assert.equal(result.userTrend.length, 7);
    assert.equal(result.userTrend.reduce((sum, point) => sum + point.count, 0), 0);
    assert.equal(result.offset, 0);
    assert.ok(result.windowLabel.length > 0);
    assert.equal(result.totalUsers, 0);
    assert.equal(result.newUsers, 0);
    assert.equal(result.serviceRevenue.length, 0);
  } finally {
    client.case.count = original.caseCount;
    client.case.groupBy = original.caseGroupBy;
    client.case.findMany = original.caseFindMany;
    client.user.findMany = original.userFindMany;
    client.user.count = original.userCount;
    client.order.aggregate = original.orderAggregate;
    client.order.findMany = original.orderFindMany;
    client.payment.aggregate = original.paymentAggregate;
    client.payment.findMany = original.paymentFindMany;
    client.$queryRaw = original.queryRaw;
  }
});
