"use client";

import { useMemo, useState } from "react";
import { MagnifyingGlass as Search, ArrowClockwise as Refresh } from "@phosphor-icons/react";
import { Group, Select, TextInput, Tooltip } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { formatPrice } from "@/lib/pricing";
import { useAdminOrders, ADMIN_ORDERS_PAGE_SIZE } from "../hooks/useAdminOrders";
import AdminOrdersTable from "./AdminOrdersTable";
import AdminOrderDetailDrawer from "./AdminOrderDetailDrawer";

const STATUS_OPTIONS = [
  { value: "all", label: "Tất cả trạng thái" },
  { value: "paid", label: "Đã thanh toán" },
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
  { value: "all", label: "Mọi nguồn nạp" },
  { value: "auto", label: "Tự động (SePay)" },
  { value: "manual", label: "Ảnh chuyển khoản" },
  { value: "other", label: "Hoàn tiền / trả sau" },
  { value: "none", label: "Không qua ví" },
];

const RECONCILED_OPTIONS = [
  { value: "all", label: "Mọi đối soát" },
  { value: "true", label: "Đã đối soát" },
  { value: "false", label: "Chưa đối soát" },
];

export default function AdminOrdersTab() {
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebouncedValue(search, 350);
  const [status, setStatus] = useState("all");
  const [paymentKind, setPaymentKind] = useState("all");
  const [depositMethod, setDepositMethod] = useState("all");
  const [reconciled, setReconciled] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const filters = useMemo(
    () => ({
      search: debouncedSearch.trim(),
      status,
      payment_kind: paymentKind,
      deposit_method: depositMethod,
      reconciled,
      page,
    }),
    [debouncedSearch, status, paymentKind, depositMethod, reconciled, page],
  );

  const { data, isLoading, isFetching, error, refetch } = useAdminOrders(filters);
  const kpis = data?.kpis;
  const totalPages = data ? Math.max(Math.ceil(data.total / ADMIN_ORDERS_PAGE_SIZE), 1) : 1;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {[
          { label: "Đơn hàng", value: kpis ? `${kpis.orders}` : "—" },
          { label: "Tổng tiền", value: kpis ? formatPrice(kpis.amount) : "—" },
          { label: "Đã đối soát", value: kpis ? `${kpis.reconciled_orders}` : "—", tone: "text-success" },
          { label: "Chưa đối soát", value: kpis ? `${kpis.unreconciled_orders}` : "—", tone: "text-warning" },
        ].map((kpi) => (
          <div key={kpi.label} className="p-3 rounded-lg border border-border-app bg-surface-app">
            <p className="text-text-muted text-[11px] uppercase tracking-wide">{kpi.label}</p>
            <p className={`font-heading text-lg font-bold ${kpi.tone ?? "text-text-app"}`}>{kpi.value}</p>
          </div>
        ))}
      </div>

      <Group gap="sm" style={{ width: "100%" }}>
        <TextInput
          placeholder="Tìm mã đơn, khách, nội dung chuyển khoản, mã GD ngân hàng..."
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
          { data: STATUS_OPTIONS, value: status, setValue: setStatus, width: 165 },
          { data: PAYMENT_KIND_OPTIONS, value: paymentKind, setValue: setPaymentKind, width: 150 },
          { data: DEPOSIT_METHOD_OPTIONS, value: depositMethod, setValue: setDepositMethod, width: 185 },
          { data: RECONCILED_OPTIONS, value: reconciled, setValue: setReconciled, width: 150 },
        ].map((select) => (
          <Select
            key={select.width}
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

      <AdminOrderDetailDrawer orderId={selectedOrderId} onClose={() => setSelectedOrderId(null)} />
    </div>
  );
}
