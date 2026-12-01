import argparse
import os
import sys
from dataclasses import asdict
from datetime import date, datetime
from pathlib import Path

from .config import RecommendationConfig
from .client import BackendError, fetch_training_data, post_recommendations
from .contract import load_training_data, write_json
from .evaluation import backtest, markdown_report
from .profiling import markdown_summary, profile
from .recommend import WIB, generate_recommendations
from .synthetic import generate_synthetic
from .validation import validate


def run_pipeline(api_url, api_key, target_date=None, generated_at=None, config=None, dry_run=False, output=None):
    if not api_url or not api_key:
        raise ValueError('REPLATE_API_URL and REPLATE_AI_API_KEY are required')
    data = load_training_data(fetch_training_data(api_url, api_key))
    if data.synthetic:
        raise ValueError('Synthetic training data cannot be sent to the backend')
    run = generate_recommendations(data, target_date, generated_at, config)
    document = asdict(run)
    if output:
        write_json(output, document)
    result = None if dry_run else post_recommendations(api_url, api_key, document)
    print(f'Target: {run.targetDate}; rekomendasi: {len(run.recommendations)}; dilewati: {len(run.skipped)}; masalah validasi: {len(run.validationIssues)}')
    if result is not None:
        print(f"Backend saved: {result['saved']}; rejected: {len(result['rejected'])}")
    return result


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="replate_ai")
    commands = parser.add_subparsers(dest="command", required=True)
    runner = commands.add_parser('run')
    runner.add_argument('--api-url')
    runner.add_argument('--target-date', type=date.fromisoformat)
    runner.add_argument('--generated-at', type=datetime.fromisoformat)
    runner.add_argument('--config', type=Path)
    runner.add_argument('--dry-run', action='store_true')
    runner.add_argument('--output', type=Path)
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
    recommend = commands.add_parser("recommend")
    recommend.add_argument("--input", type=Path, required=True)
    recommend.add_argument("--output", type=Path, required=True)
    recommend.add_argument("--target-date", type=date.fromisoformat)
    recommend.add_argument("--generated-at", type=datetime.fromisoformat)
    recommend.add_argument("--config", type=Path)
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
        if args.command == 'run':
            config = RecommendationConfig.from_json(args.config) if args.config else None
            run_pipeline(args.api_url or os.getenv('REPLATE_API_URL'), os.getenv('REPLATE_AI_API_KEY'),
                         args.target_date, args.generated_at, config, args.dry_run, args.output)
        elif args.command == "synthesize":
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
        elif args.command == "evaluate":
            data = load_training_data(args.input)
            config = RecommendationConfig.from_json(args.config) if args.config else RecommendationConfig()
            report = backtest(data, config, start_date=args.start, end_date=args.end)
            write_json(args.output, report)
            if args.markdown:
                args.markdown.parent.mkdir(parents=True, exist_ok=True)
                args.markdown.write_text(markdown_report(report), encoding="utf-8")
            print(f"Evaluasi mencakup {report['n_rows']} catatan.")
    except BackendError as exc:
        print(f'replate_ai: {exc}', file=sys.stderr)
        return 3
    except (OSError, ValueError, OverflowError) as exc:
        print(f"replate_ai: {exc}", file=sys.stderr)
        return 2
    return 0
