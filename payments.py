"""Monthly NPCI and RBI comparisons, from Measure of India’s counts and rupee values."""

from datetime import date
import math

DATA = "https://measure.thisindianlife.today/data/"
MODES = {"UPI": "UPI", "Credit": "Credit card payments", "Debit": "Debit card payments",
         "Wallets": "PPI wallets"}


def read(rows, ref):
    split = ref != "modes"
    fields = {"P2P": "Person to person", "P2M": "Person to merchant"} if split else MODES
    lines = {label: {} for label in fields}
    for row in rows:
        day = date.fromisoformat(row["date"])
        period = day.strftime("%Y-%m")
        if day.day != 1 or period in next(iter(lines.values())):
            raise ValueError("Invalid payment period")
        amounts = {}
        for label, field in fields.items():
            count = int(row[field + (" (number)" if split else ", number of transactions")])
            value = float(row[field + (" (value)" if split else ", value")])
            if count <= 0 or not math.isfinite(value) or value <= 0:
                raise ValueError("Invalid payment count or value")
            amounts[label] = count, value
            lines[label][period] = count if ref == "volume" else value / count
        if split:
            # NPCI rounds to .01 million transactions and .01 crore rupees.
            # October 2023's published values differ by .02 crore.
            count_key, value_key = "UPI, all transactions (number)", "UPI, all transactions (value)"
            parts = ("P2P", "P2M")
            tolerance = (10000, 200000 if period == "2023-10" else 100000)
        else:
            prefix = "Card payments, all (excluding cash withdrawals), "
            count_key, value_key = prefix + "number of transactions", prefix + "value"
            parts = ("Credit", "Debit")
            tolerance = (0, 1)
        for i, key in enumerate((count_key, value_key)):
            total = sum(amounts[part][i] for part in parts)
            if not math.isclose(total, float(row[key]), abs_tol=tolerance[i], rel_tol=0):
                raise ValueError("Payment components disagree with total")
    return lines


def comparison(feeds, ref):
    filename = "payments-monthly" if ref == "modes" else "npci-upi-p2p-p2m"
    return read(feeds.rows(DATA + filename + ".csv"), ref), DATA + filename + "/"
