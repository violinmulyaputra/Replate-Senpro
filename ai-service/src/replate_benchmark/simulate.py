import argparse
import csv
import json
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation
from math import ceil
from pathlib import Path
from typing import NamedTuple, TextIO

from .evaluate import MODELS
from .prepare import HOLDOUT_END, HOLDOUT_START, PRODUCTS


class SimulationRow(NamedTuple):
    menu_id: str
    date: str
    policy: str
    prediction: Decimal
    demand_proxy: int
    production: int
    simulated_sold: int
    simulated_surplus: int
    simulated_shortage: int


def production_for(prediction: Decimal) -> int:
    if not prediction.is_finite() or prediction < 0:
        raise ValueError("Prediksi harus berupa angka berhingga dan nonnegatif.")
    if prediction == 0:
        return 0
    return ceil(prediction + max(Decimal("0.10") * prediction, 1))


def simulate_rows(source: TextIO) -> list[SimulationRow]:
    reader = csv.DictReader(source, strict=True)
    if reader.fieldnames != ["menu_id", "date", "model", "actual", "prediction"]:
        raise ValueError("Gunakan forecast-predictions.csv dari evaluasi Stuttgart.")

    days = (HOLDOUT_END - HOLDOUT_START).days + 1
    keys = {
        (menu, (HOLDOUT_START + timedelta(days=offset)).isoformat(), model)
        for menu in PRODUCTS for offset in range(days) for model in MODELS
    }
    actuals = {}
    rows = []
    for row in reader:
        key = row["menu_id"], row["date"], row["model"]
        if None in row or key not in keys:
            raise ValueError(f"Baris {reader.line_num}: observasi duplikat atau di luar holdout: {key}.")
        keys.remove(key)
        try:
            demand = int(row["actual"])
            prediction = Decimal(row["prediction"])
            production = production_for(prediction)
        except (TypeError, ValueError, InvalidOperation) as error:
            raise ValueError(f"Baris {reader.line_num}: penjualan atau prediksi tidak valid.") from error
        if demand < 0 or demand != actuals.setdefault(key[:2], demand):
            raise ValueError(f"Baris {reader.line_num}: proksi permintaan negatif atau berbeda antar model.")
        sold = min(production, demand)
        rows.append(SimulationRow(
            key[0], key[1], f"{key[2]}_buffer", prediction, demand, production,
            sold, production - sold, demand - sold,
        ))
    if keys:
        raise ValueError(f"Holdout tidak lengkap: {len(keys)} prediksi tidak tersedia.")
    return sorted(rows, key=lambda row: (row.menu_id, row.date, row.policy))


def metrics(rows: list[SimulationRow]) -> dict:
    demand = sum(row.demand_proxy for row in rows)
    production = sum(row.production for row in rows)
    sold = sum(row.simulated_sold for row in rows)
    surplus = sum(row.simulated_surplus for row in rows)
    shortage = sum(row.simulated_shortage for row in rows)
    return {
        "n_observations": len(rows),
        "demand_proxy": demand,
        "production": production,
        "simulated_sold": sold,
        "simulated_surplus": surplus,
        "simulated_shortage": shortage,
        "surplus_rate": surplus / production if production else None,
        "shortage_rate": shortage / demand if demand else None,
        "demand_fulfillment_rate": sold / demand if demand else None,
        "surplus_frequency": sum(row.simulated_surplus > 0 for row in rows) / len(rows) if rows else None,
        "shortage_frequency": sum(row.simulated_shortage > 0 for row in rows) / len(rows) if rows else None,
    }


def summarize(rows: list[SimulationRow]) -> dict:
    by_policy = defaultdict(list)
    by_menu = defaultdict(lambda: defaultdict(list))
    for row in rows:
        by_policy[row.policy].append(row)
        by_menu[row.policy][row.menu_id].append(row)
    return {
        policy: {
            "overall": metrics(policy_rows),
            "per_menu": {menu: metrics(menu_rows) for menu, menu_rows in by_menu[policy].items()},
        }
        for policy, policy_rows in by_policy.items()
    }


def simulate(input_path: Path, output_dir: Path) -> None:
    with input_path.open(encoding="utf-8", newline="") as source:
        rows = simulate_rows(source)
    output_dir.mkdir(parents=True, exist_ok=True)
    with (output_dir / "policy-simulation.csv").open("w", encoding="utf-8", newline="") as output:
        writer = csv.writer(output, lineterminator="\n")
        writer.writerow(SimulationRow._fields)
        writer.writerows(rows)
    with (output_dir / "policy-metrics.json").open("w", encoding="utf-8", newline="\n") as output:
        json.dump(summarize(rows), output, indent=2, allow_nan=False)
        output.write("\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Simulasi kebijakan produksi Stuttgart.")
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--output-dir", required=True, type=Path)
    args = parser.parse_args()
    try:
        simulate(args.input, args.output_dir)
    except (OSError, ValueError, csv.Error) as error:
        parser.exit(1, f"{error}\n")
