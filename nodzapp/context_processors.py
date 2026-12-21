from django.conf import settings


def nodz_base(request):
    return {'NODZ_BASE': settings.FORCE_SCRIPT_NAME or '', 'NODZ_PRIVATE': settings.NODZ_PRIVATE,
            'NODZ_AUTOLOGIN': settings.NODZ_AUTOLOGIN, 'NODZ_PUBLIC_URL': settings.NODZ_PUBLIC_URL}
