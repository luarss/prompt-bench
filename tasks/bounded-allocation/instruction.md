`allocation.allocate(total, groups)` splits `total` seats across groups in proportion to each
group's `size`, rounding with the largest-remainder method, and returns `{name: seats}`.

Workshop organisers now need per-group limits. Each group dict may carry two new optional
keys: `min` (default 0) and `max` (default: no limit), both whole numbers of seats.

The rule with limits: there is a single rate such that every group's ideal share is
`rate × size`, clipped into the group's `[min, max]` range, and the ideal shares add up to
exactly `total`. So a group held at a limit stays there, and all the other groups remain
proportional to their sizes among themselves.

Rounding is the same as today, applied to those ideal shares: every group gets the whole part
of its ideal share, and the seats still left over go one each to the groups with the largest
fractional parts, earlier groups first on ties.

Raise `ValueError` when the limits cannot be met: the minimums add up to more than `total`,
the maximums add up to less than `total`, or a group's `min` is greater than its `max`.

Calls without limits must return exactly what they return today. Keep the function name and
signature. Use only the standard library.
Run the existing tests with `python3 -m unittest discover -s tests -t .`.
