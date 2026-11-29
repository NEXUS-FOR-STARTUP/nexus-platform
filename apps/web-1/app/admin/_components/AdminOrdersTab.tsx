"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MagnifyingGlass as Search, ArrowClockwise as Refresh } from "@phosphor-icons/react";
import { Group, Select, TextInput, Tooltip } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { formatVndAmount } from "@/lib/pricing";
import { useAdminOrders, ADMIN_ORDERS_PAGE_SIZE } from "../hooks/useAdminOrders";
import AdminOrdersTable from "./AdminOrdersTable";
import AdminOrderDetailDrawer from "./AdminOrderDetailDrawer";

const STATUS_OPTIONS = [
  { value: "all", label: "Tất cả trạng thái" },
  { value: "paid", label: "Đã cộng lượt" },
  { value: "pending", label: "Chờ thanh toán" },
  { value: "refunded", label: "Đã hoàn tiền" },
  { value: "cancelled", label: "Đã hủy" },
];

const PAYMENT_KIND_OPTIONS = [
  { value: "all", label: "Mọi hình thức" },
  { value: "wallet", label: "Ví" },
  { value: "paylater", label: "Trả sau" },
  { value: "free", label: "Miễn phí" },
];

const DEPOSIT_METHOD_OPTIONS = [
  { value: "all", label: "Mọi nguồn tiền" },
  { value: "auto", label: "SePay tự động" },
  { value: "manual", label: "Ảnh chuyển khoản" },
  { value: "other", label: "Hoàn tiền / trả sau" },
  { value: "none", label: "Không qua ví" },
];

const ACCOUNT_SCOPE_OPTIONS = [
  { value: "official", label: "Tài khoản chính thức" },
  { value: "dev", label: "Gồm tài khoản dev" },
];

function filterValue(raw: string | null, allowed: readonly string[]) {
  return raw && allowed.includes(raw) ? raw : "all";
}

export default function AdminOrdersTab({ orderId = null }: { orderId?: string | null }) {
  const searchParams = useSearchParams();
  const [search, setSearch] = useState(() => searchParams.get("search") ?? "");
  const [debouncedSearch] = useDebouncedValue(search, 350);
  const [status, setStatus] = useState(() =>
    filterValue(searchParams.get("status"), STATUS_OPTIONS.map((option) => option.value)),
  );
  const [paymentKind, setPaymentKind] = useState(() =>
    filterValue(searchParams.get("payment_kind"), PAYMENT_KIND_OPTIONS.map((option) => option.value)),
  );
  const [depositMethod, setDepositMethod] = useState(() =>
    filterValue(searchParams.get("deposit_method"), DEPOSIT_METHOD_OPTIONS.map((option) => option.value)),
  );
  const [audience, setAudience] = useState(() =>
    searchParams.get("include_dev") === "1" ? "dev" : "official",
  );
  const [page, setPage] = useState(() => {
    const rawPage = Number(searchParams.get("page"));
    return Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  });
  const router = useRouter();
  const setSelectedOrderId = (nextOrderId: string | null) => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (status !== "all") params.set("status", status);
    if (paymentKind !== "all") params.set("payment_kind", paymentKind);
    if (depositMethod !== "all") params.set("deposit_method", depositMethod);
    if (audience === "dev") params.set("include_dev", "1");
    if (page > 1) params.set("page", String(page));
    const query = params.toString();
    if (nextOrderId) router.push(`/admin/orders/${nextOrderId}${query ? `?${query}` : ""}`, { scroll: false });
    else router.replace(`/admin?tab=orders${query ? `&${query}` : ""}`, { scroll: false });
  };

  const filters = useMemo(
    () => ({
      search: debouncedSearch.trim(),
      status,
      payment_kind: paymentKind,
      deposit_method: depositMethod,
      include_dev: audience === "dev" ? true : undefined,
      page,
    }),
    [debouncedSearch, status, paymentKind, depositMethod, audience, page],
  );

  const { data, isLoading, isFetching, error, refetch } = useAdminOrders(filters);
  const kpis = data?.kpis;
  const totalPages = data ? Math.max(Math.ceil(data.total / ADMIN_ORDERS_PAGE_SIZE), 1) : 1;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {[
          { label: "Đơn hàng", value: kpis ? `${kpis.orders}` : "—" },
          { label: "Giá trị đơn", value: kpis ? formatVndAmount(kpis.amount) : "—" },
          {
            label: "Đã nhận (SePay)",
            value: kpis ? formatVndAmount(kpis.sepay_collected) : "—",
            tone: "text-success",
          },
          {
            label: "Khách còn nợ",
            value: kpis ? formatVndAmount(kpis.receivable_due) : "—",
            tone: "text-danger",
          },
        ].map((kpi) => (
          <div key={kpi.label} className="p-3 rounded-lg border border-border-app bg-surface-app">
            <p className="text-text-muted text-xs">{kpi.label}</p>
            <p className={`font-heading text-lg font-bold ${kpi.tone ?? "text-text-app"}`}>{kpi.value}</p>
          </div>
        ))}
      </div>

      <Group gap="sm" style={{ width: "100%" }}>
        <TextInput
          placeholder="Tìm mã đơn, khách, nội dung chuyển khoản, mã giao dịch ngân hàng..."
          leftSection={<Search className="w-4 h-4 text-text-muted" />}
          value={search}
          onChange={(event) => {
            setSearch(event.currentTarget.value);
            setPage(1);
          }}
          radius="md"
          style={{ flexGrow: 1, minWidth: 260 }}
        />
        {[
          { key: "status", data: STATUS_OPTIONS, value: status, setValue: setStatus, width: 165 },
          { key: "payment-kind", data: PAYMENT_KIND_OPTIONS, value: paymentKind, setValue: setPaymentKind, width: 150 },
          { key: "deposit-method", data: DEPOSIT_METHOD_OPTIONS, value: depositMethod, setValue: setDepositMethod, width: 185 },
          { key: "audience", data: ACCOUNT_SCOPE_OPTIONS, value: audience, setValue: setAudience, width: 190 },
        ].map((select) => (
          <Select
            key={select.key}
            data={select.data}
            value={select.value}
            onChange={(value) => {
              select.setValue(value || "all");
              setPage(1);
            }}
            radius="md"
            style={{ width: select.width }}
          />
        ))}
        <Tooltip label="Tải lại">
          <button
            type="button"
            onClick={() => refetch()}
            className="h-9 w-9 rounded-md border border-border-app text-text-muted flex items-center justify-center hover:bg-surface-soft"
          >
            <Refresh className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} />
          </button>
        </Tooltip>
      </Group>

      {error ? (
        <div className="p-4 bg-danger-soft border border-danger/10 text-danger rounded-xl text-sm">
          Không thể tải danh sách đơn hàng. Vui lòng thử lại sau.
        </div>
      ) : (
        <AdminOrdersTable
          items={data?.items ?? []}
          isLoading={isLoading}
          page={page}
          total={data?.total ?? 0}
          totalPages={totalPages}
          onPageChange={setPage}
          onSelect={setSelectedOrderId}
        />
      )}

      <AdminOrderDetailDrawer orderId={orderId} onClose={() => setSelectedOrderId(null)} />
    </div>
  );
}
