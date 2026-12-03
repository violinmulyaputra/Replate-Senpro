import argparse
import csv
import hashlib
import io
from collections import Counter
from datetime import date, timedelta
from pathlib import Path
from typing import TextIO

import pandas as pd

from .evaluate import predict_rows, summarize, write_forecast_report

SOURCE_HASHES = {
    "Products.csv": "09e3d91530797fb0c2c5a214f5660a6e2235521b1cf332382343c75e7708d047",
    "Transactions.csv": "36f2412969f8241e72b5f3eb395e5af13a7ba042de1e6ecdbe32bee23723ef90",
}
HOLDOUT_START = date(2025, 8, 6)
HOLDOUT_END = date(2025, 9, 30)
SERIES_FIELDS = ("outlet_id", "product_id")
SALES_COLUMNS = (*SERIES_FIELDS, "date", "sold_quantity")


def verified_source(path: Path) -> io.StringIO:
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != SOURCE_HASHES[path.name]:
        raise ValueError(f"SHA-256 tidak cocok dengan metadata Mendeley V2: {path.name}")
    return io.StringIO(raw.decode("utf-8-sig"), newline="")


def aggregate_snacks(products: TextIO, transactions: TextIO) -> pd.DataFrame:
    snacks = {}
    for row in csv.DictReader(products, strict=True):
        if row["Category"] == "Snacks":
            name, variant = row["ProductName"], row["Variant"]
            label = name if variant == "-" else f"{name} ({variant})"
            if label in snacks or row["ProductId"] in snacks.values():
                raise ValueError(f"Pemetaan produk Snacks ambigu: {label}.")
            snacks[label] = row["ProductId"]

    sales = Counter()
    receipts = set()
    reader = csv.DictReader(transactions, strict=True)
    for row in reader:
        outlet = row["Outlet"]
        receipt = (outlet, row["ReceiptNumber"])
        if not all(receipt) or receipt in receipts:
            raise ValueError(f"Baris {reader.line_num}: outlet atau nomor struk tidak valid/duplikat.")
        receipts.add(receipt)
        day = date.fromisoformat(row["Date"])
        items = [item.strip() for item in row["Items"].split(",")]
        if len(items) != int(row["TotalItem"]) or not all(items):
            raise ValueError(f"Baris {reader.line_num}: jumlah item POS tidak cocok.")
        for item in items:
            if item in snacks:
                sales[outlet, snacks[item], day] += 1

    result = pd.DataFrame(
        [(*key, quantity) for key, quantity in sorted(sales.items())], columns=SALES_COLUMNS,
    )
    result["date"] = pd.to_datetime(result["date"])
    return result


def evaluate(sales: pd.DataFrame, output_dir: Path) -> None:
    targets = [
        HOLDOUT_START + timedelta(days=offset)
        for offset in range((HOLDOUT_END - HOLDOUT_START).days + 1)
    ]
    holdout = sales["date"].between(pd.Timestamp(HOLDOUT_START), pd.Timestamp(HOLDOUT_END))
    counts = (
        len(sales), sales["product_id"].nunique(),
        len(sales[list(SERIES_FIELDS)].drop_duplicates()), int(holdout.sum()),
    )
    if counts != (3849, 9, 27, 743):
        raise ValueError(f"Statistik Snacks tidak cocok dengan audit Mendeley V2: {counts}.")
    rows = predict_rows(sales, targets, series_fields=SERIES_FIELDS, observed_only=True)
    report = summarize(
        rows, series_fields=SERIES_FIELDS,
        breakdowns=(("per_outlet", "outlet_id"), ("per_product", "product_id")),
    )
    write_forecast_report(rows, report, output_dir)
    sales.to_csv(output_dir / "sales-long.csv", index=False, lineterminator="\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Evaluasi penjualan Snacks POS Indonesia V2.")
    parser.add_argument("--input-dir", required=True, type=Path)
    parser.add_argument("--output-dir", required=True, type=Path)
    args = parser.parse_args()
    try:
        sources = {name: verified_source(args.input_dir / name) for name in SOURCE_HASHES}
        sales = aggregate_snacks(sources["Products.csv"], sources["Transactions.csv"])
        evaluate(sales, args.output_dir)
    except (OSError, ValueError, csv.Error) as error:
        parser.exit(1, f"{error}\n")
