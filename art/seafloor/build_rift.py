"""Запускает офлайн-ремастер разлома, не меняя public и исходный rift.blend."""
from pathlib import Path
import runpy
runpy.run_path(str(Path(__file__).resolve().parent / 'rift-remaster' / 'build_rift.py'), run_name='__main__')
