"use client";

import Link from "next/link";
import { ActionIcon, Badge, CopyButton, Pagination, Table, Tooltip } from "@mantine/core";
import { Copy as CopyIcon } from "@phosphor-icons/react";
import { formatPrice, formatVndAmount } from "@/lib/pricing";
import { formatDateTime } from "@/lib/datetime";
import type { AdminOrderListItem } from "@/types/admin-order";
import { PAYMENT_KIND_LABEL, paymentStatusLabel } from "./order-presentation";

function FundingCell({ item }: { item: AdminOrderListItem }) {
  return (
    <div className="flex flex-col gap-1">
      {item.funding_parts.length === 0 ? <span className="text-text-muted">—</span> : null}
      {item.funding_parts.map((part) => (
        <span key={`${part.method}-${part.label}`} className="text-xs leading-tight">
          {part.label} · {formatVndAmount(part.amount)}
        </span>
      ))}
      {item.allocation_mismatch ? (
        <Tooltip label={item.mismatch_reason ?? "Sổ ví không khớp với số tiền của đơn."}>
          <Badge color="red" variant="light" size="sm" className="w-fit">
            Lệch sổ ví
          </Badge>
        </Tooltip>
      ) : null}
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
      <Table.ScrollContainer minWidth={1000}>
        <Table striped highlightOnHover withTableBorder withColumnBorders verticalSpacing="sm" horizontalSpacing="sm">
          <Table.Thead className="bg-brand-soft">
            <Table.Tr>
              <Table.Th>Mã đơn</Table.Th>
              <Table.Th>Khách</Table.Th>
              <Table.Th>Hồ sơ</Table.Th>
              <Table.Th>Số tiền</Table.Th>
              <Table.Th>Lượt</Table.Th>
              <Table.Th>Thanh toán</Table.Th>
              <Table.Th>Nguồn tiền</Table.Th>
              <Table.Th>Ngày</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {items.map((item) => {
              const kindLabel = PAYMENT_KIND_LABEL[item.payment_kind];
              const statusLabel = paymentStatusLabel(item);
              return (
                <Table.Tr
                  key={item.id}
                  className="cursor-pointer hover:bg-surface-soft/40"
                  onClick={() => onSelect(item.id)}
                >
                  <Table.Td>
                    <div className="flex items-center gap-1">
                      <span className="font-mono text-xs">{item.id.slice(0, 8)}</span>
                      <CopyButton value={item.id} timeout={1500}>
                        {({ copied, copy }) => (
                          <Tooltip label={copied ? "Đã copy mã đầy đủ" : "Copy mã đơn đầy đủ"}>
                            <ActionIcon
                              size="xs"
                              variant="subtle"
                              aria-label="Copy mã đơn"
                              onClick={(event) => {
                                event.stopPropagation();
                                copy();
                              }}
                            >
                              <CopyIcon className="h-3 w-3" />
                            </ActionIcon>
                          </Tooltip>
                        )}
                      </CopyButton>
                    </div>
                  </Table.Td>
                  <Table.Td>
                    <div className="flex flex-col">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold">{item.user?.name ?? "Không rõ"}</span>
                        {item.user?.is_dev ? (
                          <Badge color="orange" variant="light" size="xs">
                            DEV
                          </Badge>
                        ) : null}
                      </div>
                      <span className="text-text-muted text-xs">{item.user?.email ?? "—"}</span>
                    </div>
                  </Table.Td>
                  <Table.Td>
                    {item.case_codes.length === 0 ? (
                      <span className="text-text-muted">—</span>
                    ) : (
                      <div className="flex flex-col gap-0.5">
                        {item.case_codes.map((code) => (
                          <Link
                            key={code}
                            href={`/admin?tab=cases&caseSearch=${encodeURIComponent(code)}`}
                            onClick={(event) => event.stopPropagation()}
                            className="text-xs text-brand hover:underline"
                          >
                            {code}
                          </Link>
                        ))}
                      </div>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <div className="flex flex-col">
                      <span className="font-semibold">{formatPrice(item.total_amount)}</span>
                      {item.discount_code && (
                        <span className="text-text-muted text-xs">Mã giảm giá: {item.discount_code}</span>
                      )}
                    </div>
                  </Table.Td>
                  <Table.Td>{item.credits}</Table.Td>
                  <Table.Td>
                    <div className="flex flex-col items-start gap-0.5">
                      <Badge color={item.payment_kind === "wallet" ? "brand" : "gray"} variant="light">
                        {kindLabel}
                      </Badge>
                      {statusLabel !== kindLabel ? (
                        <span className="text-xs text-text-muted">{statusLabel}</span>
                      ) : null}
                    </div>
                  </Table.Td>
                  <Table.Td>
                    <FundingCell item={item} />
                  </Table.Td>
                  <Table.Td className="whitespace-nowrap">{formatDateTime(item.created_at)}</Table.Td>
                </Table.Tr>
              );
            })}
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
