"""Texte d'un fichier envoyé (recherche, contexte de l'IA), comme les extracteurs de v1."""

import logging
import re
from pathlib import Path

logger = logging.getLogger(__name__)
MAX_CHARS = 200_000


def _pdf(path):
    from PyPDF2 import PdfReader

    return '\n'.join(page.extract_text() or '' for page in PdfReader(path).pages)


def _docx(path):
    from docx import Document

    return '\n'.join(p.text for p in Document(path).paragraphs)


def _xlsx(path):
    from openpyxl import load_workbook

    book = load_workbook(path, read_only=True, data_only=True)
    return '\n'.join(' '.join(str(c) for c in row if c is not None) for sheet in book for row in sheet.iter_rows(values_only=True))


def _pptx(path):
    from pptx import Presentation

    return '\n'.join(shape.text for slide in Presentation(path).slides for shape in slide.shapes if hasattr(shape, 'text'))


def _plain(path):
    return Path(path).read_text(encoding='utf-8', errors='replace')


EXTRACTORS = {'.pdf': _pdf, '.docx': _docx, '.xlsx': _xlsx, '.pptx': _pptx,
              '.txt': _plain, '.md': _plain, '.csv': _plain, '.json': _plain}


def extract_text(path):
    extractor = EXTRACTORS.get(Path(path).suffix.lower())
    if extractor is None:
        return ''
    try:
        return extractor(path)[:MAX_CHARS]
    except Exception:  # fichier corrompu ou protégé : le fichier reste utilisable sans son texte
        logger.warning('extraction impossible : %s', path, exc_info=True)
        return ''


# --- plan d'un document (« Éclater en nodes », toolbox/api.py : headings)

MAX_HEADINGS = 300
MAX_POINTS = 12  # puces gardées sous le titre d'une diapositive


def _nest(items):
    """[(profondeur ≥ 1, texte)] → [{text, kids}] : chaque titre range ceux, plus profonds, qui le suivent."""
    root = {'kids': []}
    stack = [(0, root)]
    for depth, text in items[:MAX_HEADINGS]:
        while stack[-1][0] >= depth:
            stack.pop()
        node = {'text': text[:300], 'kids': []}
        stack[-1][1]['kids'].append(node)
        stack.append((depth, node))
    return root['kids']


def _docx_headings(path):
    from docx import Document

    items = []
    for p in Document(path).paragraphs:
        style, text = (p.style.name if p.style is not None else '').lower(), ' '.join(p.text.split())
        level = re.match(r'(heading|titre)\s*(\d)', style)
        if text and (level or style == 'title'):
            items.append((int(level.group(2)) if level else 1, text))
    return items


def _pptx_headings(path):
    from pptx import Presentation

    items = []
    for number, slide in enumerate(Presentation(path).slides, 1):
        title = slide.shapes.title
        items.append((1, ' '.join((title.text if title is not None else '').split()) or f'Diapositive {number}'))
        points = [(2 + p.level, ' '.join(p.text.split())) for shape in slide.shapes if shape.has_text_frame and shape != title
                  for p in shape.text_frame.paragraphs if p.text.strip()]
        items += points[:MAX_POINTS]
    return items


def _pdf_headings(path):
    from PyPDF2 import PdfReader

    items = []

    def walk(entries, depth):
        for entry in entries:
            if isinstance(entry, list):
                walk(entry, depth + 1)
            elif getattr(entry, 'title', None):
                items.append((depth, ' '.join(entry.title.split())))
    walk(PdfReader(path).outline, 1)
    return items


def _md_headings(path):
    return [(len(m.group(1)), m.group(2).strip()) for m in re.finditer(r'^(#{1,6})\s+(.+?)\s*#*$', _plain(path), re.M)]


HEADINGS = {'.docx': _docx_headings, '.pptx': _pptx_headings, '.pdf': _pdf_headings, '.md': _md_headings, '.markdown': _md_headings}


def headings(path):
    """Le plan d'un document : titres (Word, Markdown), diapositives et leurs puces (PowerPoint), signets (PDF), en
    arbre [{text, kids}] ; vide s'il n'en a pas ou si le format ne s'y prête pas. Une erreur de lecture remonte."""
    reader = HEADINGS.get(Path(path).suffix.lower())
    return _nest([(d, t) for d, t in reader(path) if t]) if reader else []
