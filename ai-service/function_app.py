import os
import sys
from pathlib import Path
import azure.functions as func

sys.path.insert(0, str(Path(__file__).resolve().parent / 'src'))
from replate_ai.cli import run_pipeline

app = func.FunctionApp()


@app.timer_trigger(schedule="0 0 19 * * *", arg_name="timer")
def daily_recommendation(timer: func.TimerRequest):
    run_pipeline(os.getenv('REPLATE_API_URL'), os.getenv('REPLATE_AI_API_KEY'))
