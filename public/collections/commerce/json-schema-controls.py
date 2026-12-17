"""Fictional Draft 2020-12 controls. Python 3 with jsonschema 4.25.1."""
from jsonschema import Draft202012Validator as Validator


def check(schema, value, expected):
    Validator.check_schema(schema)
    result = Validator(schema).is_valid(value)
    if result != expected:
        raise ValueError((schema, value, result))
    print(repr(value), 'valid:' if result else 'invalid:', schema)


def exclusive(branches, value, expected):
    outcomes = [Validator(branch).is_valid(value) for branch in branches]
    if outcomes != expected:
        raise ValueError(outcomes)
    print('Branch outcomes:', outcomes)
    check({'oneOf': branches}, value, sum(expected) == 1)


numbers = [{'type': 'number'}, {'type': 'integer'}]
exclusive(numbers, 2, [True, True])
exclusive(numbers, 2.5, [True, False])
both = {'text': 'A', 'url': 'https://example.invalid/file'}
exclusive([{'required': ['text']}, {'required': ['url']}], both, [True, True])
check({'type': 'object'}, both, True)  # No exclusivity rule.

colors = ['red', 'blue', 'red']
for maximum in (1, 2):
    check({'contains': {'const': 'red'}, 'minContains': 2,
           'maxContains': maximum}, colors, maximum == 2)

pair = {'type': 'array', 'prefixItems': [{'type': 'string'}, {'type': 'integer'}],
        'items': False}
check(pair, ['SKU-7'], True)
check(pair, ['SKU-7', None], False)
check(pair, ['SKU-7', 3], True)
check(dict(pair, minItems=2), ['SKU-7'], False)
check(dict(pair, minItems=2), ['SKU-7', 3], True)


def compare_decoders(schema_text, instance_text, expected):
    """Compare these small examples, not arbitrary-precision schema validation."""
    import json
    from decimal import Decimal, localcontext

    with localcontext() as ctx:
        ctx.prec = 28
        for decoder, valid in zip((float, Decimal), expected):
            schema = json.loads(schema_text, parse_float=decoder)
            instance = json.loads(instance_text, parse_float=decoder)
            print(decoder.__name__, instance_text, '->', end=' ')
            check(schema, instance, valid)


compare_decoders('{"multipleOf":0.01}', '4.02', (False, True))
compare_decoders('{"multipleOf":0.01}', '4.021', (False, False))
compare_decoders('{"uniqueItems":true}',
                 '[9007199254740992.0,9007199254740993.0]', (False, True))
compare_decoders('{"uniqueItems":true}',
                 '[9007199254740992,9007199254740993]', (True, True))
compare_decoders('{"uniqueItems":true}',
                 '[{"x":1,"y":2},{"y":2.0,"x":1e0}]', (False, False))
