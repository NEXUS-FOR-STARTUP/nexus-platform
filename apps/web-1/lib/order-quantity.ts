/**
 * true = allow buying several packages in one order (legacy behaviour).
 * Unset/false = one package per order, so every purchase counts as its own KPI order.
 * NEXT_PUBLIC_* is inlined at build time: restart `next dev` / rebuild after changing it.
 */
export const allowMultiPackageOrder = process.env.NEXT_PUBLIC_ALLOW_MULTI_PACKAGE_ORDER === "true";

/** Clamp a UI quantity to one package per order unless the toggle allows more. */
export function orderQuantity(quantity: number): number {
  return allowMultiPackageOrder ? quantity : 1;
}
