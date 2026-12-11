def allocate(total, groups):
    if not groups:
        raise ValueError("at least one group is required")
    total_size = sum(group["size"] for group in groups)
    shares = [divmod(total * group["size"], total_size) for group in groups]
    seats = [whole for whole, _ in shares]
    leftover = total - sum(seats)
    by_remainder = sorted(range(len(groups)), key=lambda index: -shares[index][1])
    for index in by_remainder[:leftover]:
        seats[index] += 1
    return {group["name"]: seats[index] for index, group in enumerate(groups)}
