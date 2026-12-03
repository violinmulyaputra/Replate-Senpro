import argparse
import csv
import hashlib
import io
import re
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import NamedTuple

SOURCE_SHA256 = "eb7d66f029043e000016015666410ab0b6921d268b20c290a01b1c8949673e8b"
RESTAURANT_ID = "mendeley-xv5kp6mxv7-v1"
PRODUCTS = ("CALAMARI", "FISCH", "GARNELEN", "HAEHNCHEN", "KOEFTE", "LAMM", "STEAK")
HOLDOUT_START = date(2015, 9, 13)
HOLDOUT_END = date(2015, 11, 7)


class Sale(NamedTuple):
    restaurant_id: str
    menu_id: str
    date: date
    sold_quantity: int


def transform(source: io.TextIOBase) -> list[Sale]:
    reader = csv.DictReader(source, delimiter=";", strict=True)
    required = ("DEMAND_DATE", *PRODUCTS)
    headers = reader.fieldnames or []
    if any(headers.count(column) != 1 for column in required):
        raise ValueError("Kolom tanggal dan masing-masing produk wajib muncul tepat sekali.")

    observed = set()
    sales = []
    for row in reader:
        try:
            if None in row or any(row[column] is None for column in required):
                raise ValueError("Jumlah kolom tidak valid.")
            day = datetime.strptime(row["DEMAND_DATE"], "%m.%d.%Y").date()
            if day in observed:
                raise ValueError(f"Tanggal duplikat: {day}.")
            observed.add(day)
            for menu in PRODUCTS:
                quantity = row[menu].strip()
                if not re.fullmatch(r"[0-9]+", quantity):
                    raise ValueError(f"Kuantitas {menu} harus berupa integer nonnegatif.")
                sales.append(Sale(RESTAURANT_ID, menu, day, int(quantity)))
        except ValueError as error:
            raise ValueError(f"Baris {reader.line_num}: {error}") from error
    return sorted(sales, key=lambda sale: (sale.date, sale.menu_id))


def history_window(target: date) -> tuple[date, date]:
    end = target - timedelta(days=2)
    return end - timedelta(days=111), end


def holdout_dates(sales: list[Sale]) -> list[date]:
    return sorted({sale.date for sale in sales if HOLDOUT_START <= sale.date <= HOLDOUT_END})


def prepare(source: Path, output_dir: Path) -> str:
    raw = source.read_bytes()
    checksum = hashlib.sha256(raw).hexdigest()
    if checksum != SOURCE_SHA256:
        raise ValueError(f"SHA-256 CSV tidak cocok dengan metadata Mendeley V1: {checksum}")
    sales = transform(io.StringIO(raw.decode("utf-8-sig"), newline=""))
    targets = holdout_dates(sales)
    counts = (
        len({sale.date for sale in sales}),
        len({sale.menu_id for sale in sales}),
        len(sales),
        sum(sale.sold_quantity for sale in sales),
        sum(HOLDOUT_START <= sale.date <= HOLDOUT_END for sale in sales),
    )
    if counts != (760, 7, 5320, 95429, 392):
        raise ValueError(f"Statistik CSV berbeda dari audit sumber: {counts}")

    output_dir.mkdir(parents=True, exist_ok=True)
    with (output_dir / "sales-long.csv").open("w", encoding="utf-8", newline="") as output:
        writer = csv.writer(output, lineterminator="\n")
        writer.writerow(Sale._fields)
        writer.writerows(sales)
    with (output_dir / "walk-forward.csv").open("w", encoding="utf-8", newline="") as output:
        writer = csv.writer(output, lineterminator="\n")
        writer.writerow(("target_date", "history_from", "history_to"))
        writer.writerows((target, *history_window(target)) for target in targets)
    zeros = sum(sale.sold_quantity == 0 for sale in sales)
    missing = (sales[-1].date - sales[0].date).days + 1 - counts[0]
    return (
        f"{counts[0]} tanggal ({sales[0].date}–{sales[-1].date}), {counts[1]} menu, "
        f"{counts[2]} observasi, {counts[3]} porsi, {counts[4]} observasi holdout "
        f"({len(targets)} target), {zeros} nilai nol, {missing} tanggal tanpa observasi."
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Siapkan benchmark penjualan Mendeley V1.")
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--output-dir", required=True, type=Path)
    args = parser.parse_args()
    try:
        print(prepare(args.input, args.output_dir))
    except (OSError, ValueError, csv.Error) as error:
        parser.exit(1, f"{error}\n")
