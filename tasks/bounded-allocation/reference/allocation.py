from fractions import Fraction


def _clip(value, low, high):
    return min(max(value, low), high)


def _ideal_shares(rate, sizes, lows, highs):
    return [_clip(rate * size, low, high) for size, low, high in zip(sizes, lows, highs)]


def _common_rate(total, sizes, lows, highs):
    breakpoints = sorted({Fraction(bound, size) for size, low, high in zip(sizes, lows, highs) for bound in (low, high)})
    previous_point = breakpoints[0]
    previous_reached = sum(_ideal_shares(previous_point, sizes, lows, highs))
    for point in breakpoints:
        reached = sum(_ideal_shares(point, sizes, lows, highs))
        if reached == total:
            return point
        if reached > total:
            return previous_point + (point - previous_point) * Fraction(total - previous_reached, reached - previous_reached)
        previous_point, previous_reached = point, reached
    raise ValueError("limits cannot be met")


def _upper_limit(group, total, low):
    maximum = group.get("max")
    return max(total, low) if maximum is None else maximum


def _check_limits(total, lows, highs):
    if any(low > high for low, high in zip(lows, highs)):
        raise ValueError("a group's min is greater than its max")
    if sum(lows) > total:
        raise ValueError("minimums add up to more than total")
    if sum(highs) < total:
        raise ValueError("maximums add up to less than total")


def allocate(total, groups):
    if not groups:
        raise ValueError("at least one group is required")
    sizes = [group["size"] for group in groups]
    lows = [group.get("min", 0) for group in groups]
    highs = [_upper_limit(group, total, low) for group, low in zip(groups, lows)]
    _check_limits(total, lows, highs)
    rate = _common_rate(total, sizes, lows, highs)
    ideal = _ideal_shares(rate, sizes, lows, highs)
    seats = [int(share // 1) for share in ideal]
    leftover = total - sum(seats)
    by_fraction = sorted(range(len(groups)), key=lambda index: -(ideal[index] - seats[index]))
    for index in by_fraction[:leftover]:
        seats[index] += 1
    return {group["name"]: seats[index] for index, group in enumerate(groups)}
