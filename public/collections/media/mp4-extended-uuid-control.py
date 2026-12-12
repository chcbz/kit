"""Print two in-memory readbacks for a fictional top-level UUID box."""

from struct import pack, unpack

user_type = bytes.fromhex("00 11 22 33 44 55 66 77 88 99 aa bb cc dd ee ff")
fixture = pack(">I4sQ16s", 1, b"uuid", 40, user_type) + b"EXAMPLE!"

for label, data in (("complete", fixture), ("one byte missing", fixture[:-1])):
    size32, kind, declared, _ = unpack(">I4sQ16s", data[:32])
    assert size32 == 1 and kind == b"uuid"
    print(label)
    print("Header:", data[:32].hex(" "))
    print("Bytes from box start to EOF:", len(data))
    print("Declared total, header, payload, shortfall:",
          declared, 32, declared - 32, max(0, declared - len(data)))
