import { prisma } from "../../../db.js";
import { Prisma } from "@prisma/client";
import { redisPublisher } from "../../ai-engine/infrastructure/queue/omp-queue.js";
import logger from "../../../shared/infrastructure/logger.js";
import type { AdminStatsResponse, RevenueTrendPoint, CaseTrendPoint, UserTrendPoint, ServiceRevenuePoint } from "./admin-stats.dto.js";

const ADMIN_STATS_CACHE_TTL_SECONDS = Number(process.env.ADMIN_STATS_CACHE_TTL_SECONDS || 30);
const CACHE_KEY_PREFIX = "admin:stats:";
const inFlightStats = new Map<string, Promise<AdminStatsResponse>>();
const REDIS_OP_TIMEOUT_MS = 500;

async function withTimeout<T>(promise: Promise<T>, timeoutMs = REDIS_OP_TIMEOUT_MS): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("REDIS_TIMEOUT")), timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}
const VALID_PERIODS = new Set(["7d", "30d", "month", "semester", "quarter", "year"]);
const MAX_OFFSET = 520;

function normalizePeriod(raw?: string): string {
  if (raw && VALID_PERIODS.has(raw.trim().toLowerCase())) {
    return raw.trim().toLowerCase();
  }
  return "30d";
}

function normalizeOffset(raw?: string | number): number {
  const n = Math.floor(Number(raw));
  return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_OFFSET) : 0;
}

// Shift the window anchor back by N full periods so prev/next navigation stays aligned.
function shiftAnchor(now: Date, period: string, offset: number): Date {
  if (offset === 0) return now;
  const d = new Date(now);
  switch (period) {
    case "7d":
      d.setDate(d.getDate() - 7 * offset);
      break;
    case "30d":
      d.setDate(d.getDate() - 30 * offset);
      break;
    case "month":
      d.setMonth(d.getMonth() - 12 * offset);
      break;
    case "semester":
      d.setMonth(d.getMonth() - 24 * offset);
      break;
    case "quarter":
      d.setMonth(d.getMonth() - 18 * offset);
      break;
    case "year":
      d.setFullYear(d.getFullYear() - 5 * offset);
      break;
    default:
      d.setDate(d.getDate() - 30 * offset);
  }
  return d;
}

export async function invalidateAdminStatsCache(): Promise<void> {
  if (process.env.NODE_ENV === "test") return;
  const keys = Array.from(VALID_PERIODS, (period) => `${CACHE_KEY_PREFIX}${period}:0`);
  try {
    await withTimeout(redisPublisher.del(...keys));
  } catch (err) {
    logger.warn({ err }, "Failed to invalidate admin stats cache");
  }
}

interface Bucket {
  label: string;
  startDate: Date;
  endDate: Date;
  revenue: number;
  transactions: number;
  free: number;
  paid: number;
}

function generateBuckets(period: string, offset: number = 0): Bucket[] {
  const buckets: Bucket[] = [];
  const now = shiftAnchor(new Date(), period, offset);

  if (period === "7d" || period === "30d") {
    const days = period === "7d" ? 7 : 30;
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const startDate = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
      const endDate = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
      const dayStr = String(d.getDate()).padStart(2, "0");
      const monthStr = String(d.getMonth() + 1).padStart(2, "0");
      buckets.push({
        label: `${dayStr}/${monthStr}`,
        startDate,
        endDate,
        revenue: 0,
        transactions: 0,
        free: 0,
        paid: 0,
      });
    }
  } else if (period === "month") {
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const startDate = new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0);
      const endDate = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
      const monthStr = String(d.getMonth() + 1).padStart(2, "0");
      const yearShort = String(d.getFullYear()).slice(-2);
      buckets.push({
        label: `T${monthStr}/${yearShort}`,
        startDate,
        endDate,
        revenue: 0,
        transactions: 0,
        free: 0,
        paid: 0,
      });
    }
  } else if (period === "semester") {
    // 3 Semesters per year: Spring (Jan-Apr), Summer (May-Aug), Fall (Sep-Dec)
    // Build 6 past semesters
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    let currentSemIdx = currentMonth <= 4 ? 0 : currentMonth <= 8 ? 1 : 2; // 0: Spring, 1: Summer, 2: Fall

    const semNames = ["Spring", "Summer", "Fall"];
    const semRanges = [
      { startM: 0, endM: 3 },  // Jan-Apr
      { startM: 4, endM: 7 },  // May-Aug
      { startM: 8, endM: 11 }, // Sep-Dec
    ];

    for (let i = 5; i >= 0; i--) {
      let semIdx = currentSemIdx - i;
      let yr = currentYear;
      while (semIdx < 0) {
        semIdx += 3;
        yr -= 1;
      }
      const range = semRanges[semIdx];
      const startDate = new Date(yr, range.startM, 1, 0, 0, 0, 0);
      const endDate = new Date(yr, range.endM + 1, 0, 23, 59, 59, 999);
      buckets.push({
        label: `${semNames[semIdx]} ${yr}`,
        startDate,
        endDate,
        revenue: 0,
        transactions: 0,
        free: 0,
        paid: 0,
      });
    }
  } else if (period === "quarter") {
    // 4 Quarters per year: Q1 (Jan-Mar), Q2 (Apr-Jun), Q3 (Jul-Sep), Q4 (Oct-Dec)
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    let currentQIdx = Math.floor(currentMonth / 3);

    const qRanges = [
      { startM: 0, endM: 2 },
      { startM: 3, endM: 5 },
      { startM: 6, endM: 8 },
      { startM: 9, endM: 11 },
    ];

    for (let i = 5; i >= 0; i--) {
      let qIdx = currentQIdx - i;
      let yr = currentYear;
      while (qIdx < 0) {
        qIdx += 4;
        yr -= 1;
      }
      const range = qRanges[qIdx];
      const startDate = new Date(yr, range.startM, 1, 0, 0, 0, 0);
      const endDate = new Date(yr, range.endM + 1, 0, 23, 59, 59, 999);
      const yrShort = String(yr).slice(-2);
      buckets.push({
        label: `Q${qIdx + 1}/${yrShort}`,
        startDate,
        endDate,
        revenue: 0,
        transactions: 0,
        free: 0,
        paid: 0,
      });
    }
  } else if (period === "year") {
    const currentYear = now.getFullYear();
    for (let i = 4; i >= 0; i--) {
      const yr = currentYear - i;
      const startDate = new Date(yr, 0, 1, 0, 0, 0, 0);
      const endDate = new Date(yr, 11, 31, 23, 59, 59, 999);
      buckets.push({
        label: `${yr}`,
        startDate,
        endDate,
        revenue: 0,
        transactions: 0,
        free: 0,
        paid: 0,
      });
    }
  } else {
    // Default 30d
    return generateBuckets("30d", offset);
  }

  return buckets;
}

export async function getAdminStatsUseCase(period: string = "30d", offsetInput?: string | number): Promise<AdminStatsResponse> {
  const normalizedPeriod = normalizePeriod(period);
  const normalizedOffset = normalizeOffset(offsetInput);
  const cacheKey = `${CACHE_KEY_PREFIX}${normalizedPeriod}:${normalizedOffset}`;
  if (process.env.NODE_ENV !== "test") {
    try {
      const cached = await withTimeout(redisPublisher.get(cacheKey));
      if (cached) {
        return JSON.parse(cached) as AdminStatsResponse;
      }
    } catch (err) {
      logger.warn({ cacheKey, err }, "Redis get admin stats cache warning, falling back to DB");
    }
  }

  const existing = inFlightStats.get(cacheKey);
  if (existing) {
    return existing;
  }

  const queryPromise = computeAdminStats(normalizedPeriod, normalizedOffset);
  inFlightStats.set(cacheKey, queryPromise);

  try {
    const stats = await queryPromise;
    if (process.env.NODE_ENV !== "test") {
      try {
        await withTimeout(redisPublisher.set(cacheKey, JSON.stringify(stats), "EX", ADMIN_STATS_CACHE_TTL_SECONDS));
      } catch (setErr) {
        logger.warn({ cacheKey, setErr }, "Redis set admin stats cache warning");
      }
    }
    return stats;
  } finally {
    inFlightStats.delete(cacheKey);
  }
}

function buildWindowLabel(period: string, buckets: Bucket[]): string {
  if (buckets.length === 0) return "";
  const first = buckets[0];
  const last = buckets[buckets.length - 1];
  if (period === "7d" || period === "30d") {
    return `${first.startDate.toLocaleDateString("vi-VN")} – ${last.endDate.toLocaleDateString("vi-VN")}`;
  }
  return `${first.label} – ${last.label}`;
}

async function computeAdminStats(period: string, offset: number): Promise<AdminStatsResponse> {
  const buckets = generateBuckets(period, offset);
  const now = new Date();

  const bucketValues = Prisma.join(
    buckets.map(
      (b, i) =>
        Prisma.sql`(${b.label}::text, ${i}::int, ${b.startDate}::timestamptz, ${b.endDate}::timestamptz)`
    ),
    ","
  );

  // Run all primary aggregates and trend queries in parallel (1 round-trip)
  const [
    totalCases,
    totalUsers,
    packageGroups,
    nonIntakeCount,
    revenueAgg,
    slaBreachCount,
    stageGroups,
    supporterGroups,
    revenueRows,
    caseRows,
    userRows,
    serviceRows,
  ] = await Promise.all([
    // 1. Total cases
    prisma.case.count({ where: { owner: { is_dev: false } } }),

    // 1b. Total registered users (exclude system + dev accounts)
    prisma.user.count({ where: { role: { not: "system" }, is_dev: false } }),

    // 2. Cases by package_id — free vs paid
    prisma.case.groupBy({
      by: ["package_id"],
      where: { owner: { is_dev: false } },
      _count: true,
    }),

    // 3. Conversion rate denominator
    prisma.case.count({
      where: {
        user_facing_stage: { notIn: ["intake_pending", "intake_ready"] },
        owner: { is_dev: false },
      },
    }),

    // 4. Total revenue from paid orders
    prisma.order.aggregate({
      // Sponsored (pay-later) orders move no real money; cash arrives via receivable_payments.
      where: { status: "paid", receivable: { is: null }, user: { is_dev: false } },
      _sum: { total_amount: true },
    }),

    // 5. SLA breach — open cases whose 48h clock has passed
    prisma.case.count({
      where: {
        sla_deadline_at: { lte: now },
        internal_status: { notIn: ["done", "cancelled"] },
        owner: { is_dev: false },
      },
    }),

    // 6. Cases by stage
    prisma.case.groupBy({
      by: ["user_facing_stage"],
      where: { owner: { is_dev: false } },
      _count: true,
    }),

    // 7. Supporter groups
    prisma.case.groupBy({
      by: ["assigned_supporter_auth_user_id"],
      where: { owner: { is_dev: false } },
      _count: true,
    }),

    // 8. Revenue & transactions trend grouped into buckets by SQL
    prisma.$queryRaw<Array<{ label: string; ord: number; revenue: number; transactions: number }>>`
      WITH bucket(label, ord, start_date, end_date) AS (VALUES ${bucketValues})
      SELECT b.label, b.ord,
             COALESCE(SUM(o.total_amount), 0)::bigint AS revenue,
             COUNT(o.id)::int AS transactions
      FROM bucket b
      LEFT JOIN orders o
        ON o.status = 'paid'
       AND o.created_at >= b.start_date
       AND o.created_at <= b.end_date
       AND NOT EXISTS (SELECT 1 FROM receivables r WHERE r.order_id = o.id)
       AND NOT EXISTS (
         SELECT 1 FROM users u WHERE u.id = o.user_id AND u.is_dev = TRUE
       )
      GROUP BY b.label, b.ord
      ORDER BY b.ord
    `,

    // 9. Free vs paid case trend grouped into buckets by SQL
    prisma.$queryRaw<Array<{ label: string; ord: number; free: number; paid: number }>>`
      WITH bucket(label, ord, start_date, end_date) AS (VALUES ${bucketValues})
      SELECT b.label, b.ord,
             COUNT(c.id) FILTER (WHERE c.package_id IS NULL OR c.package_id = 'pkg_tf_free')::int AS free,
             COUNT(c.id) FILTER (WHERE c.package_id IS NOT NULL AND c.package_id <> 'pkg_tf_free')::int AS paid
      FROM bucket b
      LEFT JOIN cases c
        ON c.created_at >= b.start_date
       AND c.created_at <= b.end_date
       AND NOT EXISTS (
         SELECT 1 FROM users u WHERE u.id = c.owner_auth_user_id AND u.is_dev = TRUE
       )
      GROUP BY b.label, b.ord
      ORDER BY b.ord
    `,

    // 10. User registrations per bucket (exclude system + dev accounts)
    prisma.$queryRaw<Array<{ label: string; ord: number; registrations: number }>>`
      WITH bucket(label, ord, start_date, end_date) AS (VALUES ${bucketValues})
      SELECT b.label, b.ord,
             COUNT(u.id)::int AS registrations
      FROM bucket b
      LEFT JOIN users u
        ON u.created_at >= b.start_date
       AND u.created_at <= b.end_date
       AND u.role <> 'system'
       AND u.is_dev = FALSE
      GROUP BY b.label, b.ord
      ORDER BY b.ord
    `,

    // 11. Revenue by service type per bucket (same paid-order filter as revenue trend)
    prisma.$queryRaw<Array<{ label: string; ord: number; service_type: string; revenue: number }>>`
      WITH bucket(label, ord, start_date, end_date) AS (VALUES ${bucketValues})
      SELECT b.label, b.ord, oi.service_type,
             COALESCE(SUM(oi.amount), 0)::bigint AS revenue
      FROM bucket b
      LEFT JOIN orders o
        ON o.status = 'paid'
       AND o.created_at >= b.start_date
       AND o.created_at <= b.end_date
       AND NOT EXISTS (SELECT 1 FROM receivables r WHERE r.order_id = o.id)
       AND NOT EXISTS (
         SELECT 1 FROM users u WHERE u.id = o.user_id AND u.is_dev = TRUE
       )
      LEFT JOIN order_items oi ON oi.order_id = o.id
      WHERE oi.id IS NOT NULL
      GROUP BY b.label, b.ord, oi.service_type
      ORDER BY b.ord
    `,
  ]);

  let freeCases = 0;
  let paidCases = 0;
  for (const g of packageGroups) {
    if (!g.package_id || g.package_id === "pkg_tf_free") {
      freeCases += g._count;
    } else {
      paidCases += g._count;
    }
  }

  const conversionRate =
    nonIntakeCount > 0
      ? Math.round((paidCases / nonIntakeCount) * 100 * 100) / 100
      : 0;

  const totalRevenue = revenueAgg._sum.total_amount ?? 0;

  const casesByStage: Record<string, number> = {};
  for (const g of stageGroups) {
    casesByStage[g.user_facing_stage] = g._count;
  }

  // Supporter workload names (at most 1 small query for assigned supporters)
  const assignedIds = supporterGroups
    .map((g) => g.assigned_supporter_auth_user_id)
    .filter((id): id is string => id !== null);

  const supporters =
    assignedIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: assignedIds } },
          select: { id: true, name: true },
        })
      : [];

  const nameMap = new Map(supporters.map((s) => [s.id, s.name]));

  const supporterWorkload = supporterGroups
    .filter((g) => g.assigned_supporter_auth_user_id !== null)
    .map((g) => ({
      supporterId: g.assigned_supporter_auth_user_id!,
      name: nameMap.get(g.assigned_supporter_auth_user_id!) ?? "Unknown",
      caseCount: g._count,
    }));

  const revenueTrend: RevenueTrendPoint[] = revenueRows.map((r) => ({
    label: r.label,
    revenue: Number(r.revenue),
    transactions: Number(r.transactions),
  }));

  const caseTrend: CaseTrendPoint[] = caseRows.map((r) => ({
    label: r.label,
    free: Number(r.free),
    paid: Number(r.paid),
  }));

  const userTrend: UserTrendPoint[] = userRows.map((r) => ({
    label: r.label,
    count: Number(r.registrations),
  }));

  const newUsers = userTrend.reduce((sum, point) => sum + point.count, 0);

  const serviceRevenue: ServiceRevenuePoint[] = serviceRows.map((r) => ({
    label: r.label,
    serviceType: r.service_type,
    revenue: Number(r.revenue),
  }));

  // Legacy fallback for backward compatibility
  const revenueByMonth = revenueTrend.map((r) => ({
    month: r.label,
    revenue: r.revenue,
  }));

  return {
    totalCases,
    freeCases,
    paidCases,
    conversionRate,
    totalRevenue,
    slaBreachCount,
    totalUsers,
    newUsers,
    casesByStage,
    supporterWorkload,
    revenueByMonth,
    revenueTrend,
    caseTrend,
    userTrend,
    serviceRevenue,
    period,
    offset,
    windowLabel: buildWindowLabel(period, buckets),
  };
}

