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
