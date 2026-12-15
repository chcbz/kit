# CBOR text chunks: why a valid sequence of bytes can still fail

Paste `7F 61 C3 61 A9 FF` into the [CBOR chunk checker](https://kit.chcbz.net/tools/cbor-indefinite-string-chunk-readback/#worked-example). Why does it flag byte 2 when `C3 A9` spells **é**?

| Offset | Hex | Meaning |
| --- | --- | --- |
| 0 | 7F | Start an indefinite text string |
| 1 | 61 | A one-byte text chunk follows |
| 2 | C3 | Start of a two-byte UTF-8 sequence, but the chunk ends here |
| 3 | 61 | A second one-byte text chunk follows |
| 4 | A9 | A continuation byte without a leading byte in this chunk |
| 5 | FF | Break |

The first error is at offset 2. Removing both chunk headers and decoding the joined payload would hide the error. [RFC 8949 §3.2.3](https://www.rfc-editor.org/rfc/rfc8949.html#section-3.2.3) requires each text chunk to be valid UTF-8. This rule is about **CBOR chunks**, not how the transport splits a message into network packets.

## Reproduce the distinction in Python 3

This uses known payload slices, not a general CBOR parser. Offsets start at zero and ranges exclude their upper bound.

```python
wire = bytes.fromhex("7F 61 C3 61 A9 FF")
assert (wire[2:3] + wire[4:5]).decode("utf-8") == "é"
for start, end in [(2, 3), (4, 5)]:
    try:
        wire[start:end].decode("utf-8")
    except UnicodeDecodeError as exc:
        print(start + exc.start, exc.reason)
    else:
        raise AssertionError("expected a broken text chunk")

wire = bytes.fromhex("7F 60 64 41 C3 A9 E2 FF")
# Chunk 1 is empty. Chunk 2 contains A, é and an incomplete sequence.
try:
    wire[3:7].decode("utf-8")
except UnicodeDecodeError as exc:
    assert 3 + exc.start == 6
else:
    raise AssertionError("expected an incomplete final sequence")
```

For the second item, the checker reports chunk 2, payload `[3, 7)`, byte **6**. It highlights the start of the invalid sequence, not the beginning of the chunk. Keep the original capture when investigating the encoder.

## Controls and reference cases

- `7F 62 C3 A9 FF`: one valid text chunk, two payload bytes.
- `5F 41 C3 41 A9 FF`: two valid binary chunks. Do not change the type to binary to suppress a text error; the meaning would change.
- [CBOR working group streaming cases](https://github.com/cbor-wg/cbor-test-vectors/blob/7e84843b646676a715d4da21c719f263e4c43440/tests/rfc8949-appendixA/streaming.edn#L5-L16): the streamed byte string has five payload bytes, the text string nine. Each has two chunks.
- [Negative cases](https://github.com/cbor-wg/cbor-test-vectors/blob/7e84843b646676a715d4da21c719f263e4c43440/tests/rfc8949/bad.edn#L66-L89): a missing break, a chunk of the wrong type and a truncated payload are structural errors. Resolve those separately from UTF-8 validity.

For concatenated top-level items rather than one indefinite string, use the [CBOR sequence checker](https://kit.chcbz.net/tools/cbor-sequence-item-boundary-review/).
