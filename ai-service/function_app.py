import logging
from dataclasses import asdict

import azure.functions as func

from src.replate_ai.api_client import AiApiClient
from src.replate_ai.batch import run_batch

app = func.FunctionApp()


@app.timer_trigger(schedule="%AI_BATCH_SCHEDULE_UTC%", arg_name="timer", run_on_startup=False, use_monitor=True)
def production_recommendation_batch(timer: func.TimerRequest) -> None:
    if timer.past_due:
        logging.warning("Timer terlambat. Batch memakai tanggal WIB pada awal eksekusi.")
    result = run_batch(AiApiClient.from_env())
    logging.info("Ringkasan batch AI: %s", asdict(result))
    if result.failed:
        raise RuntimeError(f"Batch AI selesai dengan {result.failed} restoran gagal.")
