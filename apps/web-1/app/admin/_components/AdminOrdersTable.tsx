"use client";

import { Badge, Pagination, Table, Tooltip } from "@mantine/core";
import { formatPrice } from "@/lib/pricing";
import type { AdminOrderListItem } from "@/types/admin-order";

const PAYMENT_KIND_LABEL: Record<AdminOrderListItem["payment_kind"], string> = {
  wallet: "Ví",
  paylater: "Trả sau",
  free: "Miễn phí",
};

const formatDate = (value: string) =>
  new Date(value).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

function FundingCell({ item }: { item: AdminOrderListItem }) {
  if (item.allocation_mismatch) {
    return (
      <Tooltip label="Sổ ví không khớp với số tiền của đơn. Kiểm tra trong chi tiết.">
        <Badge color="red" variant="light">
          Không xác định
        </Badge>
      </Tooltip>
    );
  }
  const funding = item.funding;
  if (!funding || funding.auto + funding.manual + funding.other === 0) {
    return <span className="text-text-muted">—</span>;
  }
  return (
    <div className="flex flex-col gap-1">
      {funding.auto > 0 && (
        <Badge color="green" variant="light">
          Tự động · {formatPrice(funding.auto)}
        </Badge>
      )}
      {funding.manual > 0 && (
        <Badge color="yellow" variant="light">
          Ảnh · {formatPrice(funding.manual)}
        </Badge>
      )}
      {funding.other > 0 && (
        <Badge color="gray" variant="light">
          Khác · {formatPrice(funding.other)}
        </Badge>
      )}
    </div>
  );
}

export default function AdminOrdersTable({
  items,
  isLoading,
  page,
  total,
  totalPages,
  onPageChange,
  onSelect,
}: {
  items: AdminOrderListItem[];
  isLoading: boolean;
  page: number;
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onSelect: (orderId: string) => void;
}) {
  return (
    <>
      <Table.ScrollContainer minWidth={960}>
        <Table striped highlightOnHover withTableBorder withColumnBorders verticalSpacing="sm" horizontalSpacing="md">
          <Table.Thead className="bg-brand-soft">
            <Table.Tr>
              <Table.Th>Mã đơn</Table.Th>
              <Table.Th>Khách</Table.Th>
              <Table.Th>Số tiền</Table.Th>
              <Table.Th>Lượt</Table.Th>
              <Table.Th>Thanh toán</Table.Th>
              <Table.Th>Nguồn nạp</Table.Th>
              <Table.Th>Đối soát</Table.Th>
              <Table.Th>Ngày</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {items.map((item) => (
              <Table.Tr
                key={item.id}
                className="cursor-pointer hover:bg-surface-soft/40"
                onClick={() => onSelect(item.id)}
              >
                <Table.Td className="font-mono text-[11px]">{item.id.slice(0, 8)}</Table.Td>
                <Table.Td>
                  <div className="flex flex-col">
                    <span className="font-semibold">{item.user?.name ?? "Không rõ"}</span>
                    <span className="text-text-muted text-[11px]">{item.user?.email ?? "—"}</span>
                  </div>
                </Table.Td>
                <Table.Td>
                  <div className="flex flex-col">
                    <span className="font-semibold">{formatPrice(item.total_amount)}</span>
                    {item.discount_code && (
                      <span className="text-text-muted text-[11px]">Mã {item.discount_code}</span>
                    )}
                  </div>
                </Table.Td>
                <Table.Td>{item.credits}</Table.Td>
                <Table.Td>
                  <Badge color={item.payment_kind === "wallet" ? "brand" : "gray"} variant="light">
                    {PAYMENT_KIND_LABEL[item.payment_kind]}
                  </Badge>
                </Table.Td>
                <Table.Td>
                  <FundingCell item={item} />
                </Table.Td>
                <Table.Td>
                  <Badge color={item.reconciled ? "green" : "gray"} variant="light">
                    {item.reconciled ? "Đã đối soát" : "Chưa"}
                  </Badge>
                </Table.Td>
                <Table.Td className="whitespace-nowrap">{formatDate(item.created_at)}</Table.Td>
              </Table.Tr>
            ))}
            {!isLoading && items.length === 0 && (
              <Table.Tr>
                <Table.Td colSpan={8} className="text-center py-8 text-text-muted">
                  Không có đơn hàng phù hợp với bộ lọc.
                </Table.Td>
              </Table.Tr>
            )}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>

      <div className="flex items-center justify-between">
        <span className="text-text-muted text-xs">
          {isLoading ? "Đang tải..." : `${total} đơn · trang ${page}/${totalPages}`}
        </span>
        <Pagination value={page} onChange={onPageChange} total={totalPages} size="sm" />
      </div>
    </>
  );
}
