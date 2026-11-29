"use client";

import { Accordion, Badge, Table, Text } from "@mantine/core";
import { formatPrice } from "@/lib/pricing";
import type { AdminOrderDetail, AdminOrderFundingLine } from "@/types/admin-order";

const METHOD_LABEL: Record<AdminOrderFundingLine["method"], string> = {
  auto: "Chuyển khoản tự động",
  manual: "Gửi ảnh chuyển khoản",
  refund: "Hoàn tiền case",
  paylater: "Trả sau",
  other: "Khác",
};

const METHOD_COLOR: Record<AdminOrderFundingLine["method"], string> = {
  auto: "green",
  manual: "yellow",
  refund: "orange",
  paylater: "grape",
  other: "gray",
};

function evidenceFor(line: AdminOrderFundingLine) {
  if (line.bank_transaction_id) return `GD ${line.bank_transaction_id}`;
  if (line.transfer_content) return line.transfer_content;
  if (line.receivable_code) return `Trả sau ${line.receivable_code}`;
  if (line.case_code) return `Case ${line.case_code}`;
  return "—";
}

const formatTime = (value: string) =>
  new Date(value).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function AdminOrderDetailSections({ detail }: { detail: AdminOrderDetail }) {
  return (
    <Accordion multiple defaultValue={["funding", "credits"]}>
      <Accordion.Item value="funding">
        <Accordion.Control>Phân bổ nguồn tiền</Accordion.Control>
        <Accordion.Panel>
          {detail.funding_lines.length === 0 ? (
            <Text size="xs" c="dimmed">
              Không có dòng phân bổ (đơn miễn phí hoặc sổ ví không khớp).
            </Text>
          ) : (
            <Table withTableBorder verticalSpacing="xs">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Phương thức</Table.Th>
                  <Table.Th>Số tiền</Table.Th>
                  <Table.Th>Chứng từ</Table.Th>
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
                    <Table.Td>{formatPrice(line.amount)}</Table.Td>
                    <Table.Td className="text-xs">{evidenceFor(line)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )}
        </Accordion.Panel>
      </Accordion.Item>

      <Accordion.Item value="credits">
        <Accordion.Control>Lượt đã cộng ({detail.credits})</Accordion.Control>
        <Accordion.Panel>
          <Table withTableBorder verticalSpacing="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Case</Table.Th>
                <Table.Th>Dịch vụ</Table.Th>
                <Table.Th>Lượt</Table.Th>
                <Table.Th>Số dư sau</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {detail.credit_rows.map((row) => (
                <Table.Tr key={row.id}>
                  <Table.Td className="text-xs">{row.case_code}</Table.Td>
                  <Table.Td className="text-xs">{row.service_type ?? "—"}</Table.Td>
                  <Table.Td>+{row.amount}</Table.Td>
                  <Table.Td>{row.balance_after}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Accordion.Panel>
      </Accordion.Item>

      <Accordion.Item value="items">
        <Accordion.Control>Dòng đơn ({detail.items.length})</Accordion.Control>
        <Accordion.Panel>
          <Table withTableBorder verticalSpacing="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Dịch vụ</Table.Th>
                <Table.Th>Gói</Table.Th>
                <Table.Th>SL</Table.Th>
                <Table.Th>Đơn giá</Table.Th>
                <Table.Th>Thành tiền</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {detail.items.map((item) => (
                <Table.Tr key={item.id}>
                  <Table.Td className="text-xs">{item.service_type}</Table.Td>
                  <Table.Td className="text-xs">{item.package_name ?? "—"}</Table.Td>
                  <Table.Td>{item.quantity}</Table.Td>
                  <Table.Td>{formatPrice(item.unit_price)}</Table.Td>
                  <Table.Td>{formatPrice(item.amount)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Accordion.Panel>
      </Accordion.Item>

      <Accordion.Item value="ledger">
        <Accordion.Control>Sổ ví (50 dòng gần nhất)</Accordion.Control>
        <Accordion.Panel>
          <Table withTableBorder verticalSpacing="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Thời gian</Table.Th>
                <Table.Th>Loại</Table.Th>
                <Table.Th>Số tiền</Table.Th>
                <Table.Th>Số dư</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {detail.wallet_ledger.map((row) => (
                <Table.Tr key={row.id} className={row.is_order_withdrawal ? "bg-brand-soft/30" : undefined}>
                  <Table.Td className="text-[11px] whitespace-nowrap">{formatTime(row.created_at)}</Table.Td>
                  <Table.Td className="text-xs">{row.type}</Table.Td>
                  <Table.Td className={row.amount < 0 ? "text-danger" : "text-success"}>
                    {row.amount > 0 ? "+" : ""}
                    {formatPrice(row.amount)}
                  </Table.Td>
                  <Table.Td className="text-[11px]">
                    {formatPrice(row.balance_before)} → {formatPrice(row.balance_after)}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  );
}
