import os

from django.conf import settings
from django.contrib.auth import login

from nodzapp.models import NodzUser

LOOPBACK = ('127.0.0.1', '::1')


class AutoLogin:
    """Nodz local (NODZ_AUTOLOGIN=1, DEBUG seulement) : une requête du poste lui-même, sans session, est connectée au
    compte NODZ_LOCAL_EMAIL. Jamais derrière un proxy ou un tunnel (X-Forwarded-For, Cf-Connecting-Ip) : là, 127.0.0.1
    serait tout le monde."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if (settings.NODZ_AUTOLOGIN and not request.user.is_authenticated
                and request.META.get('REMOTE_ADDR') in LOOPBACK and 'HTTP_X_FORWARDED_FOR' not in request.META
                and 'HTTP_CF_CONNECTING_IP' not in request.META):
            user = NodzUser.objects.filter(email=os.environ.get('NODZ_LOCAL_EMAIL') or 'local@nodz.local', is_active=True).first()
            if user:
                login(request, user)
        return self.get_response(request)
