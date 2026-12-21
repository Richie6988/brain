from django.urls import path

from . import admin, api

urlpatterns = [
    path('dimensions', api.dimensions),
    path('gallery', api.gallery),
    path('demos', api.demos),
    path('search', api.search),
    path('side', api.side),
    path('move', api.move),
    path('portal', api.portal),
    path('reminders', api.reminders),
    path('nodes', api.node_index),
    path('nodes/meta', api.node_meta),
    path('activity', api.activity),
    path('rooms', api.rooms),
    path('public', api.public),
    path('metrics', api.metrics),
    path('jserror', api.jserror),
    path('dataset', api.dataset),
    path('outline', api.outline),
    path('headings', api.headings),
    path('open-local', api.open_local),
    path('claim', api.claim),
    path('rooms/<str:token>', api.room),
    path('admin/users', admin.users),
    path('admin/usage', admin.usage),
    path('admin/users/<int:user_id>', admin.user_detail),
]
