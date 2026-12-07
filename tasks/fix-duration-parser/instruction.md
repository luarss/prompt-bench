Bug reports for `duration.py` from users of our CLI:

1. `parse_duration("90x")` returns 0 instead of complaining, and so does `parse_duration("")`.
   Garbage silently becomes a zero timeout. Any input that is not a valid duration should
   raise ValueError.
2. `parse_duration("1H30M")` returns 0. Units should be case-insensitive, and whitespace
   between components (`"1h 30m"`) or around the whole string should be accepted.
3. `format_duration(0)` returns an empty string; it should return "0s".
   `format_duration(-5)` should raise ValueError.
4. `parse_duration("30m1h")` silently returns 5400. Components must appear in
   descending unit order (d, h, m, s) and each unit at most once; otherwise raise ValueError.

Valid durations are one or more `<non-negative integer><unit>` components, units d/h/m/s.
`parse_duration(format_duration(n)) == n` must hold for every non-negative int n.

Fix the bugs. Keep the existing function names and signatures. Use only the standard library.
Run the existing tests with `python3 -m unittest discover -s tests -t .`.
