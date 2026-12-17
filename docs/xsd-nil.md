# XSD: is a missing element the same as xsi:nil or an empty string?

An order export can pass a count check and still fail schema validation. Start with one local child in a sequence that occurs once per order:

```xml
<xs:element name="sku" type="xs:string" nillable="true"/>
```

Both occurrence bounds default to **1**. The element must appear once. It may carry an empty string or be explicitly nilled. Those states are different even if a spreadsheet displays both as blank.

The table shows the content inside `<order xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` and `</order>`. Each column changes just one feature of the declaration above.

| Inside one order | As written | Add minOccurs="0" | Change nillable to false | Add maxOccurs="unbounded" |
|---|---|---|---|---|
| No child | Fail | Pass | Fail | Fail |
| `<sku/>` | Pass | Pass | Pass | Pass |
| `<sku xsi:nil="true"/>` | Pass | Pass | Fail | Pass |
| `<sku xsi:nil="true"> </sku>` | Fail | Fail | Fail | Fail |
| `<sku xsi:nil="false">A</sku>` | Pass | Pass | Fail | Pass |
| `<sku>A</sku><sku>B</sku>` | Fail | Fail | Fail | Pass |

Two easy mistakes:

- A single space inside a nilled element is character content. Compare the third and fourth rows **before** trimming or reformatting the XML.
- When the declaration is not nillable, even writing `xsi:nil="false"` is invalid. Omitting that attribute and sending a value is different from setting it to false.

## Diagnose the failing order

1. [Count the matched children per order](https://kit.chcbz.net/tools/xsd-particle-occurrence-count-review/). Leave both bounds blank. Enter `0` and `2` on separate lines, not the total `2`. One parent is missing its child and another has a duplicate. A nilled child counts as one.
2. If the count passes, [check the nil attribute](https://kit.chcbz.net/tools/xsd-xsi-nil-nillable-review/). For the single-space case, enter `true`, `true`, `yes`, `no` in field order. Change only the third answer to `no` to model the self-closing version.
3. Validate the complete document with the receiving system's schema. Do not loosen the schema or replace missing values with empty strings without confirming the import contract.

## Reproduce all 64 checks offline

From the repository root with Node.js 22 and xmllint on PATH, run:

```sh
node docs/xsd-nil.cjs
```

[The script](xsd-nil.cjs) generates eight order variants for each of eight schemas in a temporary directory. It compares both Kit checks together against xmllint and prints the full matrix. A failing document is expected in some cells; a disagreement stops the run. No real orders are read.

This is a small XSD 1.0 example, not a validator for arbitrary XML. The empty element passes because the type is unrestricted `xs:string` with no default or fixed value. A nonempty string restriction, a numeric type, choices or repeated groups need separate checks.

References: W3C XML Schema Part 1, [element validation](https://www.w3.org/TR/xmlschema-1/#cvc-elt) and [particles](https://www.w3.org/TR/xmlschema-1/#cParticles).
