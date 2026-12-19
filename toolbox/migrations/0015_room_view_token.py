from django.db import migrations, models

import toolbox.models


def fill(apps, schema_editor):
    """Un jeton de lecture distinct pour chaque salon déjà créé (un défaut unique ne vaut qu'une fois par migration)."""
    for room in apps.get_model('toolbox', 'Room').objects.all():
        room.view_token = toolbox.models.room_token()
        room.save(update_fields=['view_token'])


class Migration(migrations.Migration):

    dependencies = [
        ('toolbox', '0014_room_visitors'),
    ]

    operations = [
        migrations.AddField(model_name='room', name='view_token', field=models.CharField(max_length=40, null=True)),
        migrations.RunPython(fill, migrations.RunPython.noop),
        migrations.AlterField(model_name='room', name='view_token',
                              field=models.CharField(default=toolbox.models.room_token, max_length=40, unique=True)),
    ]
