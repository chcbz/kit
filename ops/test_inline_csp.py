import base64
import hashlib
import runpy
import unittest
from pathlib import Path


Page = runpy.run_path(str(Path(__file__).with_name('check-public-links.py')))['Page']


class ExampleStructureTest(unittest.TestCase):
    def test_rejects_truncated_example_before_footer(self):
        page = Page('<section><pre><code>import openpyxl as xl\n<footer>Kit</footer>')
        self.assertEqual(len(page.example_errors), 3)
        self.assertTrue(Page('<pre><code>x</pre></code>').example_errors)

    def test_real_code_text_and_nested_sections(self):
        page = Page('<section><section><pre class="sample"><code>&lt;code&gt;\nprint(1)</code></pre></section></section>')
        self.assertEqual(page.example_errors, [])


def signed(body, algorithm='sha256'):
    return algorithm + '-' + base64.b64encode(hashlib.new(algorithm, body.encode()).digest()).decode()


def policy(value):
    return f'<meta http-equiv="Content-Security-Policy" content="{value}">'


class InlineCspTests(unittest.TestCase):
    def test_known_hash_allows_exact_bytes_but_rejects_an_edit(self):
        script = '\nif (a < b && b > c) run("&amp;");\n'
        meta = policy(f"script-src 'self' '{signed(script)}'")
        self.assertEqual(list(Page(f'{meta}<script>{script}</script>').inline_hash_failures()), [])
        edited = f'{meta}<script>{script.replace("run", "stop")}</script>'
        self.assertEqual(len(list(Page(edited).inline_hash_failures())), 1)

    def test_effective_script_element_policy_and_nonexecuting_content(self):
        script = 'boot();'
        meta = policy(f"script-src '{signed('other();')}'; script-src-elem '{signed(script, 'sha384')}'")
        doc = (f'{meta}<script src="/app.js"></script><script type="application/ld+json">{{}}</script>'
               f'<script type="module">{script}</script>')
        self.assertEqual(list(Page(doc).inline_hash_failures()), [])

    def test_inline_script_must_match_each_applicable_hash_policy(self):
        script = 'boot();'
        policies = policy(f"script-src '{signed(script)}'") + policy(f"default-src '{signed('stale();')}'")
        self.assertEqual(len(list(Page(f'{policies}<script>{script}</script>').inline_hash_failures())), 1)


if __name__ == '__main__':
    unittest.main()
