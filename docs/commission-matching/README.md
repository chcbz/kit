# Commission reconciliation test: both totals are $125, but only one policy clears

Try this before accepting a statement importer. The files contain fictional records for one insurer, one commission period and one currency (USD). There are no client details. Work in an isolated test copy with posting and notifications off, never in a live account.

1. Map [expected.csv](expected.csv) to the expected commissions and [statement.csv](statement.csv) to the carrier statement. Keep all row IDs as text. If the receiver cannot represent these inputs, mark the test **blocked** and document the mapping gap.
2. Match the **exact policy ID**. In this exercise, each policy expects one payment. A transaction ID must be unique within the statement. Quarantine every row sharing a repeated ID for review before clearing a policy. Do not pick a winner by row order.
3. Export the exception report. Compare row IDs, not just counts, with [answer-key.csv](answer-key.csv). Each of the four expected rows and five statement rows should be traceable exactly once, including both members of the repeated pair. A rejected duplicate is fine if the rejection log preserves the conflict and the payment remains under review.

## Why a zero total difference is not a pass

| Policy | Expected | Raw statement | What to verify |
| --- | ---: | ---: | --- |
| P-A | 50 | 50 | Only this pair clears. |
| P-B | 40 | 35 | Short by 5. |
| P-C | 25 | — | No payment row. Do not silently turn absence into a recorded zero. |
| P-X | — | 20 | Unknown policy. Do not allocate by amount. |
| P-D | 10 | 20 | S4 and S5 share T-13. Preserve both references. |

The answer key uses raw statement sum minus expected sum per policy, with an absent side contributing zero **only for the arithmetic**. The differences cancel: −5 −25 +20 +10 = 0. The last +10 is not a confirmed overpayment. If the insurer confirms S5 is a duplicate export row, excluding it brings the statement to $115, not $125.

## Two controls for a QA report

- Reverse the statement data rows, retaining the header and IDs. The findings must not depend on which T-13 appears first.
- In a separate copy, change only S5’s transaction ID to T-14. The repeated-ID flag should disappear, but two distinct payments still reference P-D. Investigate the extra payment under the one-payment rule. The raw total is unchanged.

Record receiver version, row counts, observed IDs and unresolved questions. This tests matching behavior, not commission rates, insurer policy or the validity of a payment. If you need the same exercise for supplier credits, use the [accounts payable exception worksheet](https://kit.chcbz.net/collections/commerce/supplier-statement-ap-exception-handoff.html#ambiguous-credit-reference).
