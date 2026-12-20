"""Texte d'un node venu d'un autre compte (lien public, Remixer) : seulement la mise en forme de Nodz, comme clean() de
gardien/room.js côté navigateur. Balises connues, attributs triés, liens web seulement ; le reste disparaît (son
texte reste) ou part avec son contenu (script, style, svg...). Rien ne s'exécute à l'affichage."""

import re
from html import escape
from html.parser import HTMLParser

TAGS = {'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'span', 'font', 'div', 'p', 'br', 'ul', 'ol', 'li', 'a', 'code', 'pre',
        'h1', 'h2', 'h3', 'sub', 'sup', 'blockquote', 'hr'}
DROP = {'script', 'style', 'iframe', 'object', 'svg', 'math', 'template', 'video', 'audio', 'noscript', 'textarea', 'title',
        'select', 'canvas'}  # partent avec leur contenu
DROP_EMPTY = {'img', 'embed', 'link', 'meta', 'base', 'input', 'source', 'track', 'param'}  # balises sans contenu
EMPTY = {'br', 'hr'}
BAD_STYLE = re.compile(r'url\(|expression|javascript:|@import|behavior|-moz-binding|[<>\\]', re.I)
WEB = re.compile(r'^https?://', re.I)


class _Cleaner(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out, self.open, self.dropping = [], [], 0

    def handle_starttag(self, tag, attrs):
        if tag in DROP:
            self.dropping += 1
            return
        if self.dropping or tag in DROP_EMPTY or tag not in TAGS:
            return
        kept = []
        for name, value in attrs:
            value = value or ''
            if (name == 'style' and not BAD_STYLE.search(value)) or (tag == 'font' and name in ('color', 'size', 'face')) \
                    or (tag == 'a' and name == 'href' and WEB.match(value.strip())):
                kept.append((name, value))
        if tag == 'a':
            kept += [('target', '_blank'), ('rel', 'noopener noreferrer')]
        self.out.append(f'<{tag}' + ''.join(f' {name}="{escape(value)}"' for name, value in kept) + '>')
        if tag not in EMPTY:
            self.open.append(tag)

    def handle_startendtag(self, tag, attrs):
        if tag not in DROP:  # <svg/> : rien à ouvrir
            self.handle_starttag(tag, attrs)
            if tag in self.open and self.open[-1] == tag:
                self.handle_endtag(tag)

    def handle_endtag(self, tag):
        if tag in DROP:
            self.dropping = max(0, self.dropping - 1)
        elif not self.dropping and tag in self.open:
            while self.open:
                last = self.open.pop()
                self.out.append(f'</{last}>')
                if last == tag:
                    break

    def handle_data(self, data):
        if not self.dropping:
            self.out.append(escape(data, quote=False))

    def result(self):
        self.close()
        return ''.join(self.out) + ''.join(f'</{tag}>' for tag in reversed(self.open))


def clean(markup):
    cleaner = _Cleaner()
    cleaner.feed(str(markup or ''))
    return cleaner.result()
