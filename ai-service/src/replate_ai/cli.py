import argparse
import json
import logging
import sys
from dataclasses import asdict
from datetime import date, datetime
from pathlib import Path

from .api_client import AiApiClient
from .batch import run_batch, run_restaurant
from .config import RecommendationConfig
from .contract import load_training_data, write_json
from .evaluation import backtest, markdown_report
from .profiling import markdown_summary, profile
from .recommend import WIB, generate_recommendations
from .synthetic import generate_synthetic
from .validation import validate


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="replate_ai")
    commands = parser.add_subparsers(dest="command", required=True)
    synthesize = commands.add_parser("synthesize")
    synthesize.add_argument("--seed", type=int, default=42)
    synthesize.add_argument("--start", type=date.fromisoformat, default="2026-08-03")
    synthesize.add_argument("--days", type=int, default=112)
    synthesize.add_argument("--output", type=Path, required=True)
    profiling = commands.add_parser("profile")
    profiling.add_argument("--input", type=Path, required=True)
    profiling.add_argument("--output", type=Path, required=True)
    profiling.add_argument("--as-of", type=date.fromisoformat)
    profiling.add_argument("--markdown", type=Path)
    recommend = commands.add_parser("recommend", help="Prediksi dengan Ridge dan fallback median")
    recommend.add_argument("--input", type=Path, required=True)
    recommend.add_argument("--output", type=Path, required=True)
    recommend.add_argument("--target-date", type=date.fromisoformat)
    recommend.add_argument("--generated-at", type=datetime.fromisoformat)
    recommend.add_argument("--config", type=Path)
    run_api = commands.add_parser("run-api", help="Ambil histori dan simpan rekomendasi melalui API")
    run_api.add_argument("--restaurant-id", type=int, required=True)
    run_api.add_argument("--from", dest="history_start", type=date.fromisoformat, required=True)
    run_api.add_argument("--to", dest="history_end", type=date.fromisoformat, required=True)
    run_api.add_argument("--target-date", type=date.fromisoformat, required=True)
    run_api.add_argument("--generated-at", type=datetime.fromisoformat)
    run_api.add_argument("--config", type=Path, help="Konfigurasi JSON, menggantikan AI_PREDICTOR")
    run_api.add_argument("--synthetic", action="store_true", help="Tandai histori buatan yang diekspor dari ReplateLocal")
    batch = commands.add_parser("run-batch", help="Jalankan batch dengan Ridge dan fallback median (AI_PREDICTOR=median untuk rollback)")
    batch.add_argument("--restaurant-id", type=int, action="append", help="Batasi ke ID tertentu, dapat diulang")
    batch.add_argument("--synthetic", action="store_true", help="Tandai data fixture lokal")
    batch.add_argument("--config", type=Path, help="Konfigurasi JSON, menggantikan AI_PREDICTOR")
    evaluate = commands.add_parser("evaluate", help="Evaluasi model secara kronologis")
    evaluate.add_argument("--input", type=Path, required=True)
    evaluate.add_argument("--output", type=Path, required=True)
    evaluate.add_argument("--markdown", type=Path)
    evaluate.add_argument("--start", type=date.fromisoformat)
    evaluate.add_argument("--end", type=date.fromisoformat)
    evaluate.add_argument("--config", type=Path)

    try:
        args = parser.parse_args(argv)
    except SystemExit as exc:
        return int(exc.code)
    try:
        if args.command == "synthesize":
            document = generate_synthetic(args.seed, args.start.isoformat(), args.days)
            write_json(args.output, document)
            print(f"Data sintetis berisi {len(document['productionRecords'])} catatan.")
        elif args.command == "profile":
            data = load_training_data(args.input)
            cutoff = args.as_of or datetime.now(WIB).date()
            result = validate(data, as_of=cutoff)
            report = profile(data, result, cutoff)
            write_json(args.output, report)
            if args.markdown:
                args.markdown.parent.mkdir(parents=True, exist_ok=True)
                args.markdown.write_text(markdown_summary(report), encoding="utf-8")
            print(f"Profil mencakup {report['global']['n_records_clean']} catatan valid.")
        elif args.command == "recommend":
            data = load_training_data(args.input)
            config = RecommendationConfig.from_json(args.config) if args.config else None
            run = generate_recommendations(data, args.target_date, args.generated_at, config)
            write_json(args.output, asdict(run))
            print(f"{len(run.recommendations)} rekomendasi, {len(run.skipped)} menu dilewati.")
        elif args.command == "run-api":
            if not 1 <= args.restaurant_id <= 2_147_483_647:
                raise ValueError("--restaurant-id harus berupa ID restoran yang valid.")
            if not (0 <= (args.history_end - args.history_start).days < 112
                    and args.history_end < args.target_date):
                raise ValueError("Histori harus mencakup 1–112 hari inklusif dan berakhir sebelum tanggal target.")
            client = AiApiClient.from_env()
            config = RecommendationConfig.from_json(args.config) if args.config else None
            run = run_restaurant(client, args.restaurant_id, args.history_start, args.history_end,
                                 args.target_date, args.generated_at, config, synthetic=args.synthetic)
            model = run.modelVersion if run.recommendations else "tanpa prediksi"
            print(f"API menerima {len(run.recommendations)} rekomendasi, {len(run.skipped)} menu dilewati "
                  f"karena histori tidak cukup, dan {len(run.validationIssues)} catatan validasi. "
                  f"Model: {model}. Sintetis: {'ya' if run.synthetic else 'tidak'}.")
        elif args.command == "run-batch":
            logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
            config = RecommendationConfig.from_json(args.config) if args.config else None
            result = run_batch(AiApiClient.from_env(), restaurant_ids=args.restaurant_id, synthetic=args.synthetic,
                               config=config)
            print(json.dumps(asdict(result)))
            return 1 if result.failed else 0
        elif args.command == "evaluate":
            data = load_training_data(args.input)
            config = RecommendationConfig.from_json(args.config) if args.config else RecommendationConfig()
            report = backtest(data, config, start_date=args.start, end_date=args.end)
            write_json(args.output, report)
            if args.markdown:
                args.markdown.parent.mkdir(parents=True, exist_ok=True)
                args.markdown.write_text(markdown_report(report), encoding="utf-8")
            print(f"Evaluasi mencakup {report['n_rows']} catatan.")
    except (OSError, ValueError, OverflowError) as exc:
        print(f"replate_ai: {exc}", file=sys.stderr)
        return 2
    return 0
