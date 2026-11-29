"use client";

import { useState } from "react";
import Link from "next/link";
import { Accordion, Alert, Badge, Button, Group, Table, Text } from "@mantine/core";
import { formatPrice, formatVndAmount } from "@/lib/pricing";
import { formatDateTime } from "@/lib/datetime";
import type { AdminOrderDetail, AdminOrderFundingLine, AdminOrderWalletRow } from "@/types/admin-order";
import { useReceivableSystemAccount } from "../hooks/useReceivableCaseOptions";

const METHOD_LABEL: Record<AdminOrderFundingLine["method"], string> = {
  auto: "SePay tự động",
  manual: "Ảnh chuyển khoản",
  refund: "Hoàn tiền",
  paylater: "Mua trả sau",
  other: "Khác",
};

const METHOD_COLOR: Record<AdminOrderFundingLine["method"], string> = {
  auto: "green",
  manual: "orange",
  refund: "gray",
  paylater: "blue",
  other: "gray",
};

function Evidence({
  line,
  canViewReceivables,
}: {
  line: AdminOrderFundingLine;
  canViewReceivables: boolean;
}) {
  const hasEvidence =
    line.proof_file_url || line.bank_transaction_id || line.transfer_content || line.case_code || line.receivable_code;
  if (!hasEvidence) return <span className="text-text-muted">—</span>;
  return (
    <div className="flex flex-col gap-0.5">
      {line.proof_file_url ? (
        <a href={line.proof_file_url} target="_blank" rel="noreferrer" className="text-brand hover:underline">
          Mở ảnh minh chứng
        </a>
      ) : null}
      {line.bank_transaction_id ? <span>Giao dịch {line.bank_transaction_id}</span> : null}
      {line.transfer_content ? <span>{line.transfer_content}</span> : null}
      {line.case_code ? (
        <Link
          href={`/admin?tab=cases&caseSearch=${encodeURIComponent(line.case_code)}`}
          className="text-brand hover:underline"
        >
          Hồ sơ {line.case_code}
        </Link>
      ) : null}
      {line.receivable_code ? (
        canViewReceivables ? (
          <Link
            href={`/admin/receivables?search=${encodeURIComponent(line.receivable_code)}`}
            className="text-brand hover:underline"
          >
            {line.receivable_code}
          </Link>
        ) : (
          <span>{line.receivable_code}</span>
        )
      ) : null}
    </div>
  );
}

function WalletReference({
  row,
  canViewReceivables,
}: {
  row: AdminOrderWalletRow;
  canViewReceivables: boolean;
}) {
  if (!row.reference_label) return <span className="text-text-muted">—</span>;
  if (row.reference_kind === "receivable" && canViewReceivables) {
    return (
      <Link
        href={`/admin/receivables?search=${encodeURIComponent(row.reference_label)}`}
        className="text-brand hover:underline"
      >
        {row.reference_label}
      </Link>
    );
  }
  if (row.reference_kind === "case") {
    return (
      <Link
        href={`/admin?tab=cases&caseSearch=${encodeURIComponent(row.reference_label)}`}
        className="text-brand hover:underline"
      >
        {row.reference_label}
      </Link>
    );
  }
  return <span className="font-mono text-[11px]">{row.reference_label}</span>;
}

export default function AdminOrderDetailSections({ detail }: { detail: AdminOrderDetail }) {
  const { data: systemAccount } = useReceivableSystemAccount();
  const canViewReceivables = Boolean(systemAccount);
  const [showAllLedger, setShowAllLedger] = useState(false);
  const ledger = detail.wallet_ledger;
  const orderIndexes = ledger.flatMap((row, index) => (row.is_order_withdrawal ? [index] : []));
  const contextIndexes = new Set<number>();
  for (const index of orderIndexes) {
    for (let offset = -2; offset <= 2; offset += 1) {
      const neighbour = index + offset;
      if (neighbour >= 0 && neighbour < ledger.length) contextIndexes.add(neighbour);
    }
  }
  const hasOrderRow = orderIndexes.length > 0;
  const visibleLedger = showAllLedger ? ledger : hasOrderRow ? ledger.filter((_, index) => contextIndexes.has(index)) : [];

  return (
    <Accordion multiple defaultValue={["items", "funding", "credits"]}>
      <Accordion.Item value="items">
        <Accordion.Control>Dòng đơn ({detail.items.length})</Accordion.Control>
        <Accordion.Panel>
          <Table withTableBorder verticalSpacing="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th style={{ width: "45%" }}>Gói</Table.Th>
                <Table.Th style={{ width: "15%", textAlign: "right" }}>Số lượng</Table.Th>
                <Table.Th style={{ width: "20%", textAlign: "right" }}>Đơn giá</Table.Th>
                <Table.Th style={{ width: "20%", textAlign: "right" }}>Thành tiền</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {detail.items.map((item) => (
                <Table.Tr key={item.id}>
                  <Table.Td className="text-xs">{item.package_name ?? item.service_type}</Table.Td>
                  <Table.Td className="text-right">{item.quantity}</Table.Td>
                  <Table.Td className="text-right">{formatPrice(item.unit_price)}</Table.Td>
                  <Table.Td className="text-right">{formatPrice(item.amount)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Accordion.Panel>
      </Accordion.Item>

      <Accordion.Item value="funding">
        <Accordion.Control>Đơn này đã trả bằng gì</Accordion.Control>
        <Accordion.Panel>
          <Text size="xs" c="dimmed" mb="xs">
            Các khoản tiền đã dùng để trả đơn này. “Mua trả sau” nghĩa là khách nhận hàng trước và còn nợ lại.
          </Text>
          {detail.funding_lines.length === 0 ? (
            <Text size="xs" c="dimmed">
              Không có khoản nào được ghi nhận (đơn miễn phí hoặc sổ ví lệch).
            </Text>
          ) : (
            <Table withTableBorder verticalSpacing="xs">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th style={{ width: "25%" }}>Đã trả bằng</Table.Th>
                  <Table.Th style={{ width: "20%", textAlign: "right" }}>Số tiền</Table.Th>
                  <Table.Th style={{ width: "55%" }}>Chứng từ / liên kết</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {detail.funding_lines.map((line, index) => (
                  <Table.Tr key={`${line.credit_source_id}-${index}`}>
                    <Table.Td>
                      <Badge color={METHOD_COLOR[line.method]} variant="light">
                        {METHOD_LABEL[line.method]}
                      </Badge>
                    </Table.Td>
                    <Table.Td className="text-right">{formatVndAmount(line.amount)}</Table.Td>
                    <Table.Td className="text-xs">
                      <Evidence line={line} canViewReceivables={canViewReceivables} />
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )}
        </Accordion.Panel>
      </Accordion.Item>

      <Accordion.Item value="credits">
        <Accordion.Control>Lượt được cộng từ đơn này ({detail.credits})</Accordion.Control>
        <Accordion.Panel>
          <Table withTableBorder verticalSpacing="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th style={{ width: "35%" }}>Hồ sơ</Table.Th>
                <Table.Th style={{ width: "35%" }}>Dịch vụ</Table.Th>
                <Table.Th style={{ width: "12%", textAlign: "right" }}>Lượt</Table.Th>
                <Table.Th style={{ width: "18%", textAlign: "right" }}>Sau khi cộng</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {detail.credit_rows.map((row) => (
                <Table.Tr key={row.id}>
                  <Table.Td className="text-xs">{row.case_code}</Table.Td>
                  <Table.Td className="text-xs">{row.service_type ?? "—"}</Table.Td>
                  <Table.Td className="text-right">+{row.amount}</Table.Td>
                  <Table.Td className="text-right">{row.balance_after}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
          <Text size="xs" c="dimmed" mt="xs">
            Đây là số lượt được cộng vào hồ sơ từ đơn này.
          </Text>
        </Accordion.Panel>
      </Accordion.Item>

      <Accordion.Item value="ledger">
        <Accordion.Control>Sổ ví ({detail.wallet_ledger_total} dòng)</Accordion.Control>
        <Accordion.Panel>
          <Group justify="space-between" align="center" mb="xs">
            <Text size="xs" c="dimmed">
              {showAllLedger
                ? `Toàn bộ ${detail.wallet_ledger_total} dòng`
                : hasOrderRow
                  ? `Đơn này và 2 dòng trước/sau · ${detail.wallet_ledger_total} dòng trong ví`
                  : "Không có dòng của đơn"}
            </Text>
            <Button size="xs" variant="subtle" onClick={() => setShowAllLedger((value) => !value)}>
              {showAllLedger ? "Chỉ đơn này ±2 dòng" : `Xem toàn bộ ví (${detail.wallet_ledger_total})`}
            </Button>
          </Group>
          {hasOrderRow ? (
            <Text size="xs" c="dimmed" mb="xs">
              Dòng tô màu là lần trừ tiền của đơn này. Các dòng lân cận giúp kiểm tra số dư trước và sau.
            </Text>
          ) : null}
          {!hasOrderRow && detail.total_amount > 0 ? (
            <Alert color="orange" variant="light" mb="xs">
              Không tìm thấy dòng trừ ví của đơn trong sổ ví. Đơn có thể chưa bị trừ ví hoặc sổ ví thiếu dòng.
            </Alert>
          ) : null}
          {detail.wallet_ledger.length === 0 ? (
            detail.total_amount === 0 ? (
              <Text size="xs" c="dimmed">
                Đơn 0 VND, không có giao dịch ví.
              </Text>
            ) : null
          ) : !hasOrderRow && !showAllLedger ? null : (
            <Table withTableBorder verticalSpacing="xs">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th style={{ width: "15%" }}>Thời gian</Table.Th>
                  <Table.Th style={{ width: "20%" }}>Loại</Table.Th>
                  <Table.Th style={{ width: "20%" }}>Mã tham chiếu</Table.Th>
                  <Table.Th style={{ width: "20%", textAlign: "right" }}>Số tiền</Table.Th>
                  <Table.Th style={{ width: "25%", textAlign: "right" }}>Số dư</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {visibleLedger.map((row) => (
                  <Table.Tr key={row.id} className={row.is_order_withdrawal ? "bg-brand-soft/60" : undefined}>
                    <Table.Td className="text-[11px] whitespace-nowrap">{formatDateTime(row.created_at)}</Table.Td>
                    <Table.Td>
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-xs">{row.type_label}</span>
                        {row.is_order_withdrawal ? (
                          <Badge size="xs" color="brand">
                            Đơn này
                          </Badge>
                        ) : null}
                      </div>
                    </Table.Td>
                    <Table.Td className="text-xs">
                      <WalletReference row={row} canViewReceivables={canViewReceivables} />
                    </Table.Td>
                    <Table.Td className={row.amount < 0 ? "text-right text-danger" : "text-right text-success"}>
                      {formatVndAmount(row.amount, { signed: true })}
                    </Table.Td>
                    <Table.Td className="text-right text-[11px]">
                      {formatVndAmount(row.balance_before)} → {formatVndAmount(row.balance_after)}
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )}
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  );
}
