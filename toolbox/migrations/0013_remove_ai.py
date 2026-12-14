"""Nodz sans IA : la dimension « Gardien » de chaque compte est supprimée (ses nodes, liens et modèles avec elle), puis
les tables de l'IA et les champs Stripe. Irréversible : sauvegarder la base avant."""

from django.db import migrations

HOME = 1  # dimension de départ de chaque compte


def drop_guardian_homes(apps, schema_editor):
    Agent = apps.get_model('toolbox', 'Agent')
    Layer = apps.get_model('nodzapp', 'Layer')
    Param = apps.get_model('nodzapp', 'Param')
    Preference = apps.get_model('toolbox', 'Preference')
    for owner_id, brain in Agent.objects.filter(role='orchestrator').values_list('owner_id', 'brain'):
        layer_id = ((brain or {}).get('home') or {}).get('layer') if isinstance(brain, dict) else None
        if not isinstance(layer_id, int) or layer_id == HOME:
            continue
        if Layer.objects.filter(user_id=owner_id, layer_id=layer_id).delete()[0]:  # nodes, liens et modèles en cascade
            Param.objects.filter(user_id=owner_id, layer=layer_id).update(layer=HOME)
            Param.objects.filter(user_id=owner_id, originLayer=layer_id).update(originLayer=None)
            for pref in Preference.objects.filter(owner_id=owner_id):
                pref.pinned_layers = [i for i in pref.pinned_layers if i != layer_id]
                pref.save(update_fields=['pinned_layers'])


class Migration(migrations.Migration):

    dependencies = [
        ('toolbox', '0012_premium'),
        ('nodzapp', '0020_language'),
    ]

    operations = [
        migrations.RunPython(drop_guardian_homes, migrations.RunPython.noop),
        migrations.RemoveField(model_name='preference', name='stripe_customer'),
        migrations.RemoveField(model_name='preference', name='stripe_subscription'),
        migrations.DeleteModel(name='Task'),
        migrations.DeleteModel(name='Schedule'),
        migrations.DeleteModel(name='Mission'),
        migrations.DeleteModel(name='Project'),
        migrations.DeleteModel(name='Skill'),
        migrations.DeleteModel(name='GuardianLog'),
        migrations.DeleteModel(name='ForgedTool'),
        migrations.DeleteModel(name='NodeMark'),
        migrations.DeleteModel(name='Agent'),
        migrations.DeleteModel(name='LocalModel'),
    ]
