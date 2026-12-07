`orders.py` works but is hard to read and change. Refactor it for readability and
maintainability.

Constraints:
- Keep the public function `summarize(orders, currency="USD", rates=None)` with exactly
  the same observable behaviour: same return values, same exceptions and messages,
  same handling of every edge case. Other code depends on it.
- Use only the Python standard library.
- The existing tests in `tests/` must keep passing (run them with
  `python3 -m unittest discover -s tests -t .`).
