import { test } from "node:test";
import assert from "node:assert/strict";

import { allocateFunding, type FundingLedgerRow, type FundingLine } from "../../../modules/admin/domain/order-funding.js";
import {
  buildFundingContext,
  describeFundingParts,
  describeMismatch,
  describeWalletRow,
  toReceivableView,
} from "../../../modules/admin/application/order-funding-view.js";

let seq = 0;

function row(partial: Partial<FundingLedgerRow> & Pick<FundingLedgerRow, "type" | "amount" | "balance_before" | "balance_after" | "created_at">): FundingLedgerRow {
  seq += 1;
  return {
    id: partial.id ?? `tx-${String(seq).padStart(4, "0")}`,
    wallet_id: partial.wallet_id ?? "wallet-1",
    source_id: partial.source_id ?? null,
    source_type: partial.source_type ?? null,
    ...partial,
  };
}

function credit(amount: number, balanceBefore: number, iso: string, sourceId: string): FundingLedgerRow {
  return row({
    type: "deposit",
    amount,
    balance_before: balanceBefore,
    balance_after: balanceBefore + amount,
    created_at: new Date(iso),
    source_id: sourceId,
    source_type: "deposit",
  });
}

function orderWithdrawal(amount: number, balanceBefore: number, iso: string, orderId: string): FundingLedgerRow {
  return row({
    type: "withdrawal",
    amount: -amount,
    balance_before: balanceBefore,
    balance_after: balanceBefore - amount,
    created_at: new Date(iso),
    source_id: orderId,
    source_type: "order",
  });
}

const sum = (lines: { amount: number }[]) => lines.reduce((total, line) => total + line.amount, 0);

test("one credit funds one order", () => {
  const { lines, mismatch_order_ids } = allocateFunding(
    [credit(49_000, 0, "2026-09-01T00:00:00Z", "dep-1"), orderWithdrawal(49_000, 49_000, "2026-09-01T00:01:00Z", "order-1")],
    ["order-1"],
  );

  assert.equal(lines.length, 1);
  assert.deepEqual(
    { order: lines[0].order_id, credit: lines[0].credit_source_id, amount: lines[0].amount },
    { order: "order-1", credit: "dep-1", amount: 49_000 },
  );
  assert.deepEqual(mismatch_order_ids, []);
});

test("one large credit funds several orders", () => {
  const { lines, mismatch_order_ids } = allocateFunding(
    [
      credit(237_000, 0, "2026-09-01T00:00:00Z", "dep-1"),
      orderWithdrawal(79_000, 237_000, "2026-09-02T00:00:00Z", "order-1"),
      orderWithdrawal(79_000, 158_000, "2026-09-03T00:00:00Z", "order-2"),
      orderWithdrawal(79_000, 79_000, "2026-09-04T00:00:00Z", "order-3"),
    ],
    ["order-1", "order-2", "order-3"],
  );

  assert.equal(sum(lines.filter((line) => line.order_id === "order-1")), 79_000);
  assert.equal(sum(lines.filter((line) => line.order_id === "order-2")), 79_000);
  assert.equal(sum(lines.filter((line) => line.order_id === "order-3")), 79_000);
  assert.deepEqual(mismatch_order_ids, []);
});

test("balances that revisit a previous value are not double counted", () => {
  // kimchi: 49k deposit -> spend to 0 -> 78.4k deposit -> spend
  const { lines, mismatch_order_ids } = allocateFunding(
    [
      credit(49_000, 0, "2026-09-10T00:00:00Z", "dep-1"),
      orderWithdrawal(49_000, 49_000, "2026-09-10T00:01:00Z", "order-1"),
      credit(78_400, 0, "2026-09-11T00:00:00Z", "dep-2"),
      orderWithdrawal(78_400, 78_400, "2026-09-11T00:01:00Z", "order-2"),
    ],
    ["order-1", "order-2"],
  );

  assert.equal(sum(lines.filter((line) => line.order_id === "order-1")), 49_000);
  assert.equal(sum(lines.filter((line) => line.order_id === "order-2")), 78_400);
  assert.deepEqual(mismatch_order_ids, []);
});

test("a credit created after an order cannot fund it", () => {
  const { lines, mismatch_order_ids } = allocateFunding(
    [
      orderWithdrawal(49_000, 0, "2026-09-10T00:00:00Z", "order-1"),
      credit(49_000, 0, "2026-09-11T00:00:00Z", "dep-1"),
    ],
    ["order-1"],
  );

  assert.equal(lines.length, 0);
  assert.deepEqual(mismatch_order_ids, ["order-1"]);
});

test("same timestamp rows are ordered by the balance chain", () => {
  const deposit = credit(49_000, 0, "2026-09-10T00:00:00Z", "dep-1");
  const withdrawal = orderWithdrawal(49_000, 49_000, "2026-09-10T00:00:00Z", "order-1");
  // Deliberately give the withdrawal an id that sorts before the deposit's id.
  withdrawal.id = "aaa";
  deposit.id = "zzz";

  const { lines, mismatch_order_ids } = allocateFunding([withdrawal, deposit], ["order-1"]);
  assert.equal(sum(lines), 49_000);
  assert.deepEqual(mismatch_order_ids, []);
});

test("refund credit can fund an order", () => {
  const refund = row({
    type: "refund",
    amount: 39_500,
    balance_before: 0,
    balance_after: 39_500,
    created_at: new Date("2026-10-23T20:25:00Z"),
    source_id: "case-1",
    source_type: "case_refund",
  });
  const { lines } = allocateFunding(
    [refund, orderWithdrawal(39_500, 39_500, "2026-10-24T00:00:00Z", "order-1")],
    ["order-1"],
  );

  assert.equal(lines[0].credit_type, "refund");
  assert.equal(lines[0].credit_source_id, "case-1");
  assert.equal(lines[0].amount, 39_500);
});

test("a withdrawal larger than available credit marks the order as mismatched", () => {
  const { mismatch_order_ids } = allocateFunding(
    [credit(20_000, 0, "2026-09-10T00:00:00Z", "dep-1"), orderWithdrawal(49_000, 20_000, "2026-09-11T00:00:00Z", "order-1")],
    ["order-1"],
  );

  assert.deepEqual(mismatch_order_ids, ["order-1"]);
});

test("a broken balance chain marks every order in that wallet", () => {
  const { mismatch_order_ids } = allocateFunding(
    [
      credit(49_000, 0, "2026-09-10T00:00:00Z", "dep-1"),
      orderWithdrawal(49_000, 50_000, "2026-09-11T00:00:00Z", "order-1"), // 50k != 49k
    ],
    ["order-1"],
  );

  assert.deepEqual(mismatch_order_ids, ["order-1"]);
});

const fundingContext = buildFundingContext(
  [
    {
      id: "dep-manual",
      transfer_content: "CRTOPUP1A2B3C",
      bank_transaction_id: null,
      verification_source: "manual",
      proof_file_url: null,
      bank_credited_at: null,
    },
    {
      id: "dep-auto",
      transfer_content: "CRTOPUP4D5E6F",
      bank_transaction_id: "103112353",
      verification_source: "auto",
      proof_file_url: null,
      bank_credited_at: new Date("2026-11-27T23:19:20Z"),
    },
  ],
  [{ id: "rec-1", code: "CRDEBT63FC7B", amount_due: 79_000 }],
  [{ id: "case-1", case_code: "NX-355810" }],
);

function fundingLine(over: Partial<FundingLine> & Pick<FundingLine, "credit_type" | "amount" | "credit_source_id">): FundingLine {
  return {
    order_id: "order-1",
    credit_id: `credit-${++seq}`,
    ...over,
  };
}

test("funding parts carry the source name and case/receivable code", () => {
  const parts = describeFundingParts(
    [
      fundingLine({ credit_type: "deposit", credit_source_id: "dep-manual", amount: 60_000 }),
      fundingLine({ credit_type: "refund", credit_source_id: "case-1", amount: 19_000 }),
      fundingLine({ credit_type: "adjustment", credit_source_id: "rec-1", amount: 79_000 }),
      fundingLine({ credit_type: "deposit", credit_source_id: "dep-auto", amount: 49_000 }),
    ],
    fundingContext,
  );

  assert.deepEqual(
    parts.map((part) => [part.method, part.label, part.amount]),
    [
      ["auto", "SePay", 49_000],
      ["manual", "Ảnh chuyển khoản", 60_000],
      ["refund", "Hoàn tiền hồ sơ NX-355810", 19_000],
      ["paylater", "Mua trả sau CRDEBT63FC7B", 79_000],
    ],
  );
});

test("mismatch reason names the missing or excess amount", () => {
  assert.equal(describeMismatch(79_000, 60_000, true), "Thiếu 19,000 VND trong sổ ví trước giao dịch");
  assert.equal(describeMismatch(79_000, 80_000, true), "Sổ ví ghi vượt 1,000 VND so với giá trị đơn");
  assert.equal(describeMismatch(79_000, 79_000, true), "Sổ ví bị đứt quãng, không khớp số dư");
  assert.equal(describeMismatch(79_000, 79_000, false), null);
});

test("wallet rows get a Vietnamese type and a reference code", () => {
  const adjustment = row({
    type: "adjustment",
    amount: 79_000,
    balance_before: 0,
    balance_after: 79_000,
    created_at: new Date("2026-11-27T16:19:16Z"),
    source_id: "rec-1",
    source_type: "platform_bonus",
  });
  const refund = row({
    type: "refund",
    amount: 19_000,
    balance_before: 0,
    balance_after: 19_000,
    created_at: new Date("2026-11-27T16:19:17Z"),
    source_id: "case-1",
    source_type: "case_refund",
  });
  const withdrawal = orderWithdrawal(79_000, 79_000, "2026-11-27T16:19:18Z", "order-12345678");

  assert.deepEqual(describeWalletRow(adjustment, fundingContext), {
    type_label: "Cấp tiền mua trả sau",
    reference_label: "CRDEBT63FC7B",
    reference_kind: "receivable",
  });
  assert.deepEqual(describeWalletRow(refund, fundingContext), {
    type_label: "Hoàn tiền cho hồ sơ",
    reference_label: "NX-355810",
    reference_kind: "case",
  });
  assert.deepEqual(describeWalletRow(withdrawal, fundingContext), {
    type_label: "Trừ tiền cho đơn",
    reference_label: "#order-12",
    reference_kind: "order",
  });
});

test("order receivable view reports outstanding after payments and write-offs", () => {
  const view = toReceivableView({
    id: "rec-1",
    code: "CRDEBT63FC7B",
    amount_due: 100_000,
    payments: [{ applied_amount: 30_000 }],
    adjustments: [{ amount: 10_000 }],
  });

  assert.equal(view?.amount_due, 100_000);
  assert.equal(view?.outstanding, 60_000);
  assert.equal(toReceivableView(null), null);
});
