"""Caminhos dos arquivos que vêm junto com o programa (funciona no .exe do PyInstaller e rodando direto)."""
import os
import sys


def base():
    if getattr(sys, 'frozen', False):
        return getattr(sys, '_MEIPASS', os.path.dirname(sys.executable))
    return os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def recurso(*partes):
    return os.path.join(base(), 'recursos', *partes)


def web(*partes):
    return os.path.join(base(), 'web', *partes)
