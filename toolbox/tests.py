import json
import os
import tempfile
from datetime import timedelta
from unittest import mock

from django.test import TestCase, TransactionTestCase, override_settings
from django.utils import timezone

from nodzapp.models import NodzUser


class ToolboxApiTests(TestCase):
    def setUp(self):
        self.user = NodzUser.objects.create_user(email='a@nodz.local', password='pw-123456')
        self.admin = NodzUser.objects.create_user(email='root@nodz.local', password='pw-123456', is_staff=True)
        self.client.force_login(self.user)

    def send(self, method, url, body=None):
        return getattr(self.client, method)(url, json.dumps(body or {}), content_type='application/json')

    def test_auth(self):
        self.assertEqual(self.client.get('/api/v1/toolbox/dimensions').status_code, 200)
        self.client.logout()
        self.assertEqual(self.client.get('/api/v1/toolbox/dimensions').status_code, 401)

    def test_personal_gallery(self):
        body = {'name': 'Mon trio', 'nodes': [{'x': -100, 'y': 0, 'text': '<b>A</b>', 'color': '#33FF99', 'shape': 'square', 'radius': 90},
                                              {'x': 100, 'y': 0, 'text': 'B', 'color': 'red;x', 'radius': 5000}, {'x': 0, 'y': 120, 'text': 'C'}],
                'links': [[0, 1], [1, 2], [2, 9], [1, 1], 'x']}
        saved = self.send('post', '/api/v1/toolbox/gallery', body).json()['models']
        self.assertEqual(len(saved), 1)
        model = saved[0]
        self.assertEqual((model['name'], model['links']), ('Mon trio', [[0, 1], [1, 2]]))  # liens hors des nodes écartés
        self.assertEqual((model['nodes'][1]['color'], model['nodes'][1]['radius'], model['nodes'][0]['shape']), ('', 600.0, 'square'))
        self.assertEqual(self.send('post', '/api/v1/toolbox/gallery', {'name': 'vide', 'nodes': []}).status_code, 400)
        self.client.force_login(self.admin)
        self.assertEqual(self.client.get('/api/v1/toolbox/gallery').json()['models'], [])  # chacun ses modèles
        self.client.force_login(self.user)
        self.assertEqual(self.client.delete(f"/api/v1/toolbox/gallery?id={model['id']}").json()['models'], [])

    def test_nodes_for_filters(self):
        from nodzapp.models import Layer, Node

        layer = Layer.objects.create(user=self.user, layer_id=1, layer_name='Home')
        for i in (1, 2, 3):
            Node.objects.create(user=self.user, node_id=i, layer=layer, text_content='<b>Kyoto</b> &amp; Nara' if i == 3 else '')
        data = self.client.get('/api/v1/toolbox/nodes').json()
        self.assertEqual(sorted(data['nodes']), ['N-1', 'N-2', 'N-3'])
        self.assertGreater(data['nodes']['N-3']['modified'], 0)
        self.assertEqual((data['nodes']['N-3']['layer'], data['nodes']['N-3']['text']), (1, 'Kyoto & Nara'))  # toutes les dimensions, texte brut
        self.assertEqual(data['layers'], {'1': 'Home'})


class DatasetTests(TestCase):
    def test_excel_rows_come_back_as_text(self):
        import io

        from django.core.files.uploadedfile import SimpleUploadedFile
        from openpyxl import Workbook

        book = Workbook()
        sheet = book.active
        sheet.append(['Nom', 'Catégorie', None])
        sheet.append(['Vélo cargo', 'Urbain', 1290.5])
        sheet.append([None, None, None])
        sheet.append(['VTT', 'Sport', 899])
        data = io.BytesIO()
        book.save(data)
        self.client.force_login(NodzUser.objects.create_user(email='x@nodz.local', password='pw-123456'))
        r = self.client.post('/api/v1/toolbox/dataset', {'file': SimpleUploadedFile('velos.xlsx', data.getvalue())})
        self.assertEqual(r.json()['rows'], [{'Nom': 'Vélo cargo', 'Catégorie': 'Urbain', 'colonne 3': '1290.5'},
                                            {'Nom': 'VTT', 'Catégorie': 'Sport', 'colonne 3': '899'}])
        r = self.client.post('/api/v1/toolbox/dataset', {'file': SimpleUploadedFile('faux.xlsx', b'pas un classeur')})
        self.assertEqual(r.status_code, 400)

class OutlineTests(TestCase):
    def test_xmind_new_and_legacy(self):
        import io
        import zipfile

        from django.core.files.uploadedfile import SimpleUploadedFile

        def archive(name, content):
            data = io.BytesIO()
            with zipfile.ZipFile(data, 'w') as zf:
                zf.writestr(name, content)
            return SimpleUploadedFile('carte.xmind', data.getvalue())

        self.client.force_login(NodzUser.objects.create_user(email='o@nodz.local', password='pw-123456'))
        sheet = [{'rootTopic': {'title': 'Projet', 'children': {'attached': [{'title': 'Budget'}, {'title': 'Équipe', 'children': {'attached': [{'title': 'Alice'}]}}]}}}]
        r = self.client.post('/api/v1/toolbox/outline', {'file': archive('content.json', json.dumps(sheet))})
        self.assertEqual(r.json()['tree'], {'text': 'Projet', 'kids': [{'text': 'Budget', 'kids': []},
                                            {'text': 'Équipe', 'kids': [{'text': 'Alice', 'kids': []}]}]})
        legacy = ('<xmap-content xmlns="urn:xmind:xmap:xmlns:content:2.0"><sheet><topic><title>Racine</title><children>'
                  '<topics type="attached"><topic><title>Idée</title></topic></topics></children></topic></sheet></xmap-content>')
        r = self.client.post('/api/v1/toolbox/outline', {'file': archive('content.xml', legacy)})
        self.assertEqual(r.json()['tree'], {'text': 'Racine', 'kids': [{'text': 'Idée', 'kids': []}]})
        self.assertEqual(self.client.post('/api/v1/toolbox/outline', {'file': SimpleUploadedFile('x.xmind', b'nope')}).status_code, 400)

class HeadingsTests(TestCase):
    """« Éclater en nodes » : le plan d'un document Word, PowerPoint ou Markdown, en arbre ; seulement ses nodes."""

    def setUp(self):
        from nodzapp.models import Layer

        self.media = tempfile.TemporaryDirectory()
        self.addCleanup(self.media.cleanup)
        override = override_settings(MEDIA_ROOT=self.media.name)
        override.enable()
        self.addCleanup(override.disable)
        self.user = NodzUser.objects.create_user(email='h@nodz.local', password='pw-123456')
        self.client.force_login(self.user)
        self.layer = Layer.objects.create(user=self.user, layer_id=1, layer_name='Home')

    def node(self, number, name, data):
        from django.core.files.base import ContentFile

        from nodzapp.models import Node

        node = Node.objects.create(user=self.user, node_id=number, layer=self.layer, file_name=name)
        node.file.save(name, ContentFile(data))
        return f'N-{number}'

    def kids(self, ref):
        return self.client.get('/api/v1/toolbox/headings', {'id': ref})

    def test_word_powerpoint_and_markdown_plans(self):
        import io

        from docx import Document
        from pptx import Presentation

        doc = Document()
        doc.add_heading('Contexte', 1)
        doc.add_paragraph('du texte courant, ignoré')
        doc.add_heading('Marché', 2)
        doc.add_heading('Plan', 1)
        data = io.BytesIO()
        doc.save(data)
        self.assertEqual(self.kids(self.node(1, 'note.docx', data.getvalue())).json()['kids'], [
            {'text': 'Contexte', 'kids': [{'text': 'Marché', 'kids': []}]}, {'text': 'Plan', 'kids': []}])

        deck = Presentation()
        slide = deck.slides.add_slide(deck.slide_layouts[1])
        slide.shapes.title.text = 'Objectifs'
        slide.placeholders[1].text_frame.text = 'Grandir'
        data = io.BytesIO()
        deck.save(data)
        self.assertEqual(self.kids(self.node(2, 'deck.pptx', data.getvalue())).json()['kids'], [
            {'text': 'Objectifs', 'kids': [{'text': 'Grandir', 'kids': []}]}])

        md = '# Voyage\n\ntexte\n\n## Tokyo\n## Kyoto\n'.encode()
        self.assertEqual(self.kids(self.node(3, 'plan.md', md)).json()['kids'], [
            {'text': 'Voyage', 'kids': [{'text': 'Tokyo', 'kids': []}, {'text': 'Kyoto', 'kids': []}]}])

    def test_only_own_document_nodes(self):
        ref = self.node(1, 'plan.md', b'# A')
        self.assertEqual(self.kids('N-99').status_code, 404)
        self.assertEqual(self.kids('abc').status_code, 404)
        other = NodzUser.objects.create_user(email='x@nodz.local', password='pw-123456')
        self.client.force_login(other)
        self.assertEqual(self.kids(ref).status_code, 404)


class DimensionsTests(TestCase):
    def test_pinned_dimensions_and_counts(self):
        from nodzapp.models import Layer, Node

        user = NodzUser.objects.create_user(email='d@nodz.local', password='pw-123456')
        home, budget = Layer.objects.create(user=user, layer_name='Home'), Layer.objects.create(user=user, layer_name='Budget')
        Node.objects.create(user=user, layer=budget, node_id=1)
        Node.objects.create(user=user, layer=budget, node_id=2, archive=True)
        self.client.force_login(user)
        r = self.client.patch('/api/v1/toolbox/dimensions', {'pinned': [budget.layer_id, 99, budget.layer_id]}, content_type='application/json')
        self.assertEqual(r.json(), {'pinned': [budget.layer_id], 'counts': {str(budget.layer_id): 1}})  # dimension inconnue écartée
        self.assertEqual(self.client.get('/api/v1/toolbox/dimensions').json()['pinned'], [budget.layer_id])
        self.assertEqual(self.client.patch('/api/v1/toolbox/dimensions', {'pinned': 'x'}, content_type='application/json').status_code, 400)
        self.assertEqual(home.layer_id, 1)

class OpenLocalTests(TestCase):
    # Liens locaux des nodes : ouverts par le système seulement quand Nodz tourne sur le poste (DEBUG, sans proxy).
    def setUp(self):
        self.client.force_login(NodzUser.objects.create_user(email='l@nodz.local', password='x'))
        self.dir = tempfile.mkdtemp()
        self.doc = os.path.join(self.dir, 'rapport final.pdf')
        open(self.doc, 'wb').close()

    def open(self, path, **extra):
        with mock.patch('toolbox.api.system_open') as opener:
            response = self.client.post('/api/v1/toolbox/open-local', json.dumps({'path': path}), content_type='application/json', **extra)
        return response, opener

    def test_opens_a_file_or_folder_on_this_machine(self):
        with override_settings(DEBUG=True):
            for path in (self.doc, self.dir):
                response, opener = self.open(path)
                self.assertEqual(response.status_code, 200)
                opener.assert_called_once_with(os.path.realpath(path))

    def test_never_online(self):
        response, opener = self.open(self.doc)  # DEBUG=False : un serveur en ligne
        self.assertEqual((response.status_code, response.json()['error']), (403, 'local'))
        with override_settings(DEBUG=True):
            for header in ('HTTP_X_FORWARDED_FOR', 'HTTP_CF_CONNECTING_IP'):  # derrière un proxy ou un tunnel
                response, opener = self.open(self.doc, **{header: '203.0.113.9'})
                self.assertEqual(response.status_code, 403)
                opener.assert_not_called()

    def test_programs_and_missing_paths_are_refused(self):
        script = os.path.join(self.dir, 'install.sh')
        open(script, 'w').close()
        with override_settings(DEBUG=True):
            response, opener = self.open(script)
            self.assertEqual((response.status_code, response.json()['error']), (403, 'program'))
            if os.name == 'posix':  # un exécutable sans extension
                tool = os.path.join(self.dir, 'outil')
                open(tool, 'w').close()
                os.chmod(tool, 0o755)
                response, _ = self.open(tool)
                self.assertEqual((response.status_code, response.json()['error']), (403, 'program'))
            response, _ = self.open(os.path.join(self.dir, 'absent.pdf'))
            self.assertEqual((response.status_code, response.json()['error']), (404, 'absent'))
        opener.assert_not_called()


class SearchTests(TestCase):
    def test_search_all_dimensions(self):
        from nodzapp.models import Layer, Node

        user = NodzUser.objects.create_user(email='s@nodz.local', password='pw-123456')
        home, budget = Layer.objects.create(user=user, layer_name='Home'), Layer.objects.create(user=user, layer_name='Budget')
        Node.objects.create(user=user, layer=home, node_id=1, text_content='<b>Voyage</b> au Japon')
        Node.objects.create(user=user, layer=budget, node_id=2, text_content='Budget voyage')
        Node.objects.create(user=user, layer=budget, node_id=3, text_content='Loyer')
        self.client.force_login(user)
        results = self.client.get('/api/v1/toolbox/search?q=voyage').json()['results']
        self.assertEqual(sorted((r['id'], r['dimension']) for r in results), [('N-1', 'Home'), ('N-2', 'Budget')])
        self.assertIn('Voyage au Japon', [r['text'] for r in results])
        self.assertEqual(self.client.get('/api/v1/toolbox/search?q=').json()['results'], [])

    def test_document_hit_names_its_file(self):
        from nodzapp.models import Layer, Node

        user = NodzUser.objects.create_user(email='d@nodz.local', password='pw-123456')
        home = Layer.objects.create(user=user, layer_name='Home')
        Node.objects.create(user=user, layer=home, node_id=1, type='file', file_name='rapport.pdf',
                            file_text_content='Introduction. ' * 20 + 'Le budget du voyage est fixé. ' + 'Suite. ' * 20)
        self.client.force_login(user)
        hit, = self.client.get('/api/v1/toolbox/search?q=voyage').json()['results']
        self.assertEqual(hit['file'], 'rapport.pdf')
        self.assertIn('budget du voyage', hit['text'])
        self.assertTrue(hit['text'].startswith('…') and hit['text'].endswith('…'))

class NodeMetaTests(TestCase):
    def test_created_modified_and_author(self):
        from nodzapp.models import Layer, Node

        user = NodzUser.objects.create_user(email='ada@nodz.local', password='pw-123456', username='Ada')
        layer = Layer.objects.create(user=user, layer_name='Home')
        for n in (1, 2):
            Node.objects.create(user=user, layer=layer, node_id=n)
        other = NodzUser.objects.create_user(email='x@nodz.local', password='pw-123456')
        Node.objects.create(user=other, layer=Layer.objects.create(user=other, layer_name='X'), node_id=4)
        self.client.force_login(user)
        nodes = self.client.get('/api/v1/toolbox/nodes/meta?ids=N-1,N-2,N-4,x').json()['nodes']
        self.assertEqual({k: v['author'] for k, v in nodes.items()}, {'N-1': 'Ada', 'N-2': 'Ada'})  # N-4 : pas à lui
        self.assertIn('T', nodes['N-1']['created'])


class SideViewTests(TestCase):
    def test_all_dimensions_links_and_portals(self):
        from nodzapp.models import Layer, Link, Node

        user = NodzUser.objects.create_user(email='side@nodz.local', password='pw-123456')
        other = NodzUser.objects.create_user(email='other@nodz.local', password='pw-123456')
        home, far = Layer.objects.create(user=user, layer_name='Home'), Layer.objects.create(user=user, layer_name='Loin')
        Node.objects.create(user=user, layer=home, node_id=1, y_coordinate=120.4, text_content='<b>Porte</b>', quantum='[{"node": "N-3", "layer": "2"}]')
        Node.objects.create(user=user, layer=home, node_id=2, text_content='Voisin', type='image', image_content='data:image/png;base64,AAAA')
        Node.objects.create(user=user, layer=far, node_id=3, quantum='[{"node": "N-1", "layer": "1"}]', type='file', file_name='rapport.pdf')
        Node.objects.create(user=user, layer=far, node_id=4, archive=True)
        Node.objects.create(user=other, layer=Layer.objects.create(user=other, layer_name='X'), node_id=5)
        Link.objects.create(user=user, link_id=1, linkA='N-1', linkB='N-2', layer=home)
        Link.objects.create(user=user, link_id=2, linkA='N-3', linkB='N-4', layer=far)  # vers un node archivé
        self.client.force_login(user)
        data = self.client.get('/api/v1/toolbox/side').json()
        self.assertEqual([(n['id'], n['layer']) for n in data['nodes']], [('N-1', 1), ('N-2', 1), ('N-3', 2)])
        self.assertEqual(data['nodes'][0]['y'], 120)
        self.assertEqual((data['nodes'][0]['text'], data['nodes'][0]['html']), ('Porte', '<b>Porte</b>'))
        self.assertNotIn('image', data['nodes'][0])  # images et documents : pour leurs seuls nodes
        self.assertEqual(data['nodes'][1]['image'], 'data:image/png;base64,AAAA')
        self.assertEqual((data['nodes'][2]['type'], data['nodes'][2]['file']), ('file', 'rapport.pdf'))
        self.assertEqual(data['links'], [['N-1', 'N-2']])
        self.assertEqual(data['portals'], [['N-1', 'N-3']])
        self.assertEqual([layer['name'] for layer in data['layers']], ['Home', 'Loin'])

class RemindersTests(TestCase):
    def test_list_all_dimensions_set_move_and_clear(self):
        from nodzapp.models import Layer, Node

        from . import reminders

        user = NodzUser.objects.create_user(email='rappel@nodz.local', password='pw-123456')
        other = NodzUser.objects.create_user(email='autre@nodz.local', password='pw-123456')
        home, far = Layer.objects.create(user=user, layer_name='Home'), Layer.objects.create(user=user, layer_name='Projets')
        Node.objects.create(user=user, layer=home, node_id=1, text_content='<b>Appeler</b> Paul', notification='09-10-2030 09:00')
        Node.objects.create(user=user, layer=far, node_id=2, text_content='Rendre le rapport', notification='01-02-2031 14:30')  # au-delà d'une semaine
        Node.objects.create(user=user, layer=far, node_id=3, text_content='Sans rappel')
        Node.objects.create(user=user, layer=far, node_id=4, text_content='Abîmé', notification='bientôt')
        Node.objects.create(user=other, layer=Layer.objects.create(user=other, layer_name='X'), node_id=5, notification='09-10-2030 08:00')
        self.client.force_login(user)
        data = self.client.get('/api/v1/toolbox/reminders').json()['reminders']
        self.assertEqual([(r['id'], r['layer'], r['dimension'], r['at'], r['text']) for r in data],
                         [('N-1', 1, 'Home', '2030-10-09T09:00', 'Appeler Paul'), ('N-2', 2, 'Projets', '2031-02-01T14:30', 'Rendre le rapport')])
        moved = self.client.post('/api/v1/toolbox/reminders', {'ref': 'N-3', 'at': '2030-12-24 18h'}, content_type='application/json')
        self.assertEqual(Node.objects.get(user=user, node_id=3).notification, '24-12-2030 18:00')
        self.assertEqual(len(moved.json()['reminders']), 3)
        self.client.post('/api/v1/toolbox/reminders', {'ref': 'N-1', 'at': None}, content_type='application/json')
        self.assertEqual(Node.objects.get(user=user, node_id=1).notification, '')
        refused = self.client.post('/api/v1/toolbox/reminders', {'ref': 'N-5', 'at': '2030-10-09 09:00'}, content_type='application/json')
        self.assertEqual(refused.status_code, 400)  # le node d'un autre compte
        self.assertEqual(Node.objects.get(node_id=5).notification, '09-10-2030 08:00')
        self.assertEqual(self.client.post('/api/v1/toolbox/reminders', {'ref': 'N-3', 'at': 'vendredi'}, content_type='application/json').status_code, 400)
        self.assertEqual(reminders.parse('2030-10-09').hour, 9)  # sans heure : 9 h

class AdminConsoleTests(TestCase):
    def setUp(self):
        self.user = NodzUser.objects.create_user(email='u@nodz.local', password='pw-123456')
        self.admin = NodzUser.objects.create_user(email='root@nodz.local', password='pw-123456', is_staff=True)

    def test_staff_only(self):
        self.client.force_login(self.user)
        self.assertEqual(self.client.get('/api/v1/toolbox/admin/users').status_code, 403)

    def test_users_and_staff(self):
        from nodzapp.models import Layer, Node

        Node.objects.create(user=self.user, layer=Layer.objects.create(user=self.user, layer_name='Home'), node_id=1)
        self.client.force_login(self.admin)
        data = self.client.get('/api/v1/toolbox/admin/users').json()
        row = next(u for u in data['users'] if u['id'] == self.user.pk)
        self.assertEqual((row['nodes'], row['staff']), (1, False))
        url = f'/api/v1/toolbox/admin/users/{self.user.pk}'
        self.assertTrue(self.client.patch(url, {'staff': True}, content_type='application/json').json()['user']['staff'])
        r = self.client.patch(f'/api/v1/toolbox/admin/users/{self.admin.pk}', {'staff': False}, content_type='application/json')
        self.assertEqual(r.status_code, 400)  # jamais son propre droit
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.is_staff)


class RoomTests(TransactionTestCase):
    """Salons : un relais par salon, l'accès vérifié, l'auteur signé par le serveur, l'hôte seul maître."""

    def setUp(self):
        self.host = NodzUser.objects.create_user(email='hote@nodz.local', password='pw-123456', username='Hote')  # ouvrir : tout compte
        self.guest = NodzUser.objects.create_user(email='invite@nodz.local', password='pw-123456', username='Invite')

    def connect(self, token, user, query=''):
        from channels.routing import URLRouter
        from channels.testing import WebsocketCommunicator

        from nodzapp.routing import websocket_urlpatterns

        socket = WebsocketCommunicator(URLRouter(websocket_urlpatterns), f'/ws/room/{token}/{query}')
        socket.scope['user'] = user
        return socket

    def test_api_opens_one_room_and_closes_it(self):
        self.client.force_login(self.host)
        first = self.client.post('/api/v1/toolbox/rooms', {'name': 'Atelier'}, content_type='application/json').json()['room']
        again = self.client.post('/api/v1/toolbox/rooms', {}, content_type='application/json').json()['room']
        self.assertEqual(first['token'], again['token'])
        self.assertTrue(self.client.get(f"/api/v1/toolbox/rooms/{first['token']}").json()['mine'])
        self.client.force_login(self.guest)
        self.assertEqual(self.client.get(f"/api/v1/toolbox/rooms/{first['token']}").json()['host'], 'Hote')
        self.client.force_login(self.host)
        self.assertIsNone(self.client.delete('/api/v1/toolbox/rooms').json()['room'])
        self.assertEqual(self.client.get(f"/api/v1/toolbox/rooms/{first['token']}").status_code, 404)

    def test_relay_signs_sender_and_guards_host_powers(self):
        from asgiref.sync import async_to_sync
        from django.contrib.auth.models import AnonymousUser

        from .models import Room

        room = Room.objects.create(host=self.host, name='Atelier')

        async def scenario():
            host, guest = self.connect(room.token, self.host), self.connect(room.token, self.guest)
            self.assertTrue((await host.connect())[0])
            self.assertEqual((await host.receive_json_from())['me']['host'], True)
            self.assertTrue((await guest.connect())[0])
            await guest.receive_json_from()  # welcome
            joined = await host.receive_json_from()
            self.assertEqual((joined['t'], joined['from']['name']), ('join', 'Invite'))
            # L'invité se fait passer pour l'hôte : le serveur signe de sa vraie identité.
            await guest.send_json_to({'t': 'save', 'data': [{'id': 7}], 'from': {'id': self.host.pk, 'host': True}})
            relayed = await host.receive_json_from()
            self.assertEqual((relayed['t'], relayed['from']['id'], relayed['from']['host']), ('save', self.guest.pk, False))
            await guest.send_json_to({'t': 'state', 'nodes': []})  # réservé à l'hôte : ignoré
            await guest.send_json_to({'t': 'gather', 'x0': 0, 'x1': 1, 'y0': 0, 'y1': 1})
            await guest.send_json_to({'t': 'close'})
            self.assertTrue(await host.receive_nothing(0.2))
            await host.send_json_to({'t': 'gather', 'x0': 0, 'x1': 1, 'y0': 0, 'y1': 1, 'layer': 1})
            self.assertEqual((await guest.receive_json_from())['t'], 'gather')
            await host.send_json_to({'t': 'kick', 'user': self.guest.pk})
            self.assertEqual((await guest.receive_json_from())['t'], 'kick')
            self.assertEqual((await guest.receive_output())['type'], 'websocket.close')
            again = self.connect(room.token, self.guest)
            self.assertFalse((await again.connect())[0])  # exclu
            stranger = self.connect(room.token, AnonymousUser())
            self.assertFalse((await stranger.connect())[0])
            await host.disconnect()

        async_to_sync(scenario)()
        self.assertEqual(Room.objects.get().banned, [self.guest.pk])

    def test_pseudo_and_avatar_are_chosen_but_signed_by_the_server(self):
        from asgiref.sync import async_to_sync

        from .models import Room

        room = Room.objects.create(host=self.host, name='Atelier')

        async def scenario():
            host = self.connect(room.token, self.host)
            await host.connect()
            await host.receive_json_from()  # welcome
            guest = self.connect(room.token, self.guest, '?name=%20Zo%C3%A9%0A%20la%20%20brave&avatar=fox')
            await guest.connect()
            me = (await guest.receive_json_from())['me']
            self.assertEqual((me['name'], me['avatar'], me['host']), ('Zoé la brave', 'fox', False))  # contrôle retiré, espaces resserrés
            self.assertEqual((await host.receive_json_from())['from']['name'], 'Zoé la brave')
            # Changer de profil : un avatar inconnu est refusé, un pseudo trop long coupé, l'hôte ne s'usurpe pas.
            await guest.send_json_to({'t': 'profile', 'name': 'Hote' + 'x' * 40, 'avatar': '<img>', 'host': True, 'data': 'rien'})
            changed = await host.receive_json_from()
            self.assertEqual(changed, {'t': 'profile', 'from': {'id': self.guest.pk, 'name': ('Hote' + 'x' * 40)[:24], 'host': False, 'avatar': None,
                                                                'reader': False}})
            await guest.send_json_to({'t': 'profile', 'name': '   ', 'avatar': 'owl'})  # pseudo vide : il garde le sien
            self.assertEqual((await host.receive_json_from())['from']['name'], ('Hote' + 'x' * 40)[:24])
            await guest.disconnect()
            await host.disconnect()

        async_to_sync(scenario)()

    def test_the_read_link_only_shows_presence(self):
        from asgiref.sync import async_to_sync

        from .models import Room

        room = Room.objects.create(host=self.host, name='Atelier')
        self.client.force_login(self.guest)
        self.assertTrue(self.client.get(f'/api/v1/toolbox/rooms/{room.view_token}').json()['reader'])
        self.assertFalse(self.client.get(f'/api/v1/toolbox/rooms/{room.token}').json()['reader'])

        async def scenario():
            host, reader = self.connect(room.token, self.host), self.connect(room.view_token, self.guest)
            await host.connect()
            await host.receive_json_from()  # welcome
            await reader.connect()
            self.assertTrue((await reader.receive_json_from())['me']['reader'])
            self.assertTrue((await host.receive_json_from())['from']['reader'])  # join
            for kind in ('save', 'delete', 'type'):
                await reader.send_json_to({'t': kind, 'data': [{'id': 7}], 'id': 'N-7', 'html': 'x'})
            self.assertTrue(await host.receive_nothing(0.2))
            await reader.send_json_to({'t': 'cursor', 'x': 1, 'y': 2})
            self.assertEqual((await host.receive_json_from())['t'], 'cursor')
            mirror = self.connect(room.view_token, self.host)  # l'hôte par le lien de lecture reste l'hôte
            await mirror.connect()
            self.assertFalse((await mirror.receive_json_from())['me']['reader'])
            await mirror.disconnect()
            await reader.disconnect()
            await host.disconnect()

        async_to_sync(scenario)()

    def test_timer_and_poll_belong_to_the_host_and_readers_do_not_vote(self):
        from asgiref.sync import async_to_sync

        from .models import Room

        room = Room.objects.create(host=self.host, name='Atelier')
        third = NodzUser.objects.create_user(email='lecteur@nodz.local', password='pw-123456', username='Lecteur')

        async def scenario():
            host, guest, reader = self.connect(room.token, self.host), self.connect(room.token, self.guest), self.connect(room.view_token, third)
            await host.connect()
            await host.receive_json_from()  # welcome
            await guest.connect()
            await guest.receive_json_from()  # welcome
            await host.receive_json_from()  # join
            await reader.connect()
            await reader.receive_json_from()  # welcome
            await host.receive_json_from()  # join
            await guest.receive_json_from()  # join
            # Un invité ne lance ni minuteur ni vote ; un lecteur ne vote pas.
            await guest.send_json_to({'t': 'timer', 'running': True, 'left': 60000, 'total': 60000})
            await guest.send_json_to({'t': 'poll', 'state': 'open', 'id': 'x', 'votes': 99})
            await reader.send_json_to({'t': 'vote', 'poll': 'p1', 'node': 'N-1', 'delta': 1})
            self.assertTrue(await host.receive_nothing(0.2))
            # L'hôte lance ; chacun le reçoit, signé de l'hôte.
            await host.send_json_to({'t': 'poll', 'state': 'open', 'id': 'p1', 'votes': 3})
            for socket in (guest, reader):
                got = await socket.receive_json_from()
                self.assertEqual((got['t'], got['from']['host']), ('poll', True))
            await host.send_json_to({'t': 'timer', 'running': True, 'left': 60000, 'total': 60000, 'to': self.guest.pk})
            self.assertEqual((await guest.receive_json_from())['t'], 'timer')
            self.assertTrue(await reader.receive_nothing(0.2))  # ciblé : l'invité seulement
            # Un invité vote : relayé avec son identité signée.
            await guest.send_json_to({'t': 'vote', 'poll': 'p1', 'node': 'N-1', 'delta': 1, 'from': {'id': self.host.pk}})
            vote = await host.receive_json_from()
            self.assertEqual((vote['t'], vote['from']['id'], vote['node']), ('vote', self.guest.pk, 'N-1'))
            for socket in (reader, guest, host):
                await socket.disconnect()

        async_to_sync(scenario)()

class TraceTests(TransactionTestCase):
    """Qui a fait quoi : le relais trace chaque node sauvegardé ou supprimé au nom signé de son auteur ; la visite en
    tire le dernier auteur, le panneau du salon l'activité."""

    def setUp(self):
        from nodzapp.models import Layer

        from .models import Room

        self.host = NodzUser.objects.create_user(email='hote@nodz.local', password='pw-123456', username='Hote')
        self.guest = NodzUser.objects.create_user(email='invite@nodz.local', password='pw-123456', username='Invite')
        self.room = Room.objects.create(host=self.host)
        self.layer = Layer.objects.create(user=self.host, layer_id=1, layer_name='Home')

    def node(self, number, **fields):
        from nodzapp.models import Node

        return Node.objects.create(user=self.host, layer=self.layer, node_id=number, **fields)

    def test_the_relay_traces_gestures_and_the_tour_names_the_last_author(self):
        from asgiref.sync import async_to_sync
        from channels.routing import URLRouter
        from channels.testing import WebsocketCommunicator

        from nodzapp.models import Node
        from nodzapp.routing import websocket_urlpatterns

        from .models import NodeTrace

        self.node(1)
        self.node(2, lock=True)

        def connect(user, query=''):
            socket = WebsocketCommunicator(URLRouter(websocket_urlpatterns), f'/ws/room/{self.room.token}/{query}')
            socket.scope['user'] = user
            return socket

        async def scenario():
            host, guest = connect(self.host), connect(self.guest, '?name=Zo%C3%A9')
            await host.connect()
            await host.receive_json_from()
            await guest.connect()
            await guest.receive_json_from()
            await guest.send_json_to({'t': 'save', 'data': [{'id': 1, 'x': 5}, {'linkid': 3}]})
            await guest.send_json_to({'t': 'save', 'data': [{'id': 7}]})
            await guest.send_json_to({'t': 'delete', 'data': [{'id': 2}, {'id': 7}]})  # 2 verrouillé : l'hôte le garde
            await host.send_json_to({'t': 'save', 'to': self.guest.pk, 'data': [{'id': 2}]})  # renvoi ciblé : pas un geste
            await guest.send_json_to({'t': 'save', 'data': 'rien'})
            await host.receive_nothing(0.3)
            await guest.disconnect()
            await host.disconnect()

        async_to_sync(scenario)()
        self.assertEqual(list(NodeTrace.objects.order_by('pk').values_list('node_id', 'kind', 'author_name')),
                         [(1, 'save', 'Zoé'), (7, 'create', 'Zoé'), (7, 'delete', 'Zoé')])
        self.client.force_login(self.host)
        meta = self.client.get('/api/v1/toolbox/nodes/meta?ids=N-1,N-2').json()['nodes']
        self.assertEqual((meta['N-1']['author'], meta['N-2']['author']), ('Zoé', 'Hote'))
        Node.objects.filter(node_id=1).update(modified_at=NodeTrace.objects.get(node_id=1).at + timedelta(minutes=5))
        self.assertEqual(self.client.get('/api/v1/toolbox/nodes/meta?ids=N-1').json()['nodes']['N-1']['author'], 'Hote')  # retouché depuis
        self.client.force_login(self.guest)
        rows = self.client.get(f'/api/v1/toolbox/activity?room={self.room.token}').json()['activity']
        self.assertEqual([(r['node'], r['kind']) for r in rows], [('N-7', 'delete'), ('N-7', 'create'), ('N-1', 'save')])
        self.assertEqual(self.client.get('/api/v1/toolbox/activity').json()['activity'], [])  # le sien : rien


class VisitorTests(TransactionTestCase):
    """Entrer sans compte par le lien d'un salon : un compte jetable, lié au salon, qui lit sans écrire."""

    def setUp(self):
        from .models import Room

        self.host = NodzUser.objects.create_user(email='hote@nodz.local', password='pw-123456', username='Hote')
        self.room = Room.objects.create(host=self.host, name='Atelier')

    def enter(self, token=None):
        return self.client.post(f'/r/{token or self.room.token}')

    def test_the_door_creates_nothing_until_one_enters(self):
        from django.test import override_settings

        page = self.client.get(f'/r/{self.room.token}')
        self.assertContains(page, 'Atelier')
        self.assertEqual(NodzUser.objects.count(), 1)  # un aperçu de lien ne crée pas de compte
        with override_settings(NODZ_PRIVATE=True):
            response = self.enter()
        self.assertRedirects(response, f'/universe?room={self.room.token}', fetch_redirect_response=False)
        visitor = NodzUser.objects.get(visitor__room=self.room)
        self.assertFalse(visitor.has_usable_password())
        self.assertEqual(self.client.get('/universe').context['visitor'], True)
        self.assertEqual(self.client.get('/r/inconnu').status_code, 404)

    def test_the_door_previews_the_host_dimension_without_its_text(self):
        from nodzapp.models import Layer, Link, Node, Param

        Param.objects.create(user=self.host, layer=1)
        layer = Layer.objects.create(user=self.host, layer_id=1, layer_name='Home')
        for i, shape in ((1, 'circle'), (2, 'square')):
            Node.objects.create(user=self.host, layer=layer, node_id=i, x_coordinate=i * 200, y_coordinate=0, radius=50,
                                shape=shape, color='#B89AF2', text_content=f'secret-{i}')
        Link.objects.create(user=self.host, layer=layer, linkA='N-1', linkB='N-2')
        page = self.client.get(f'/r/{self.room.token}').content.decode()
        self.assertIn('class="preview"', page)
        self.assertEqual((page.count('<circle'), page.count('<rect'), page.count('<line')), (1, 1, 1))
        self.assertNotIn('secret', page)

    def test_visitors_and_guests_get_readable_names(self):
        from .names import ANIMALS

        self.client.post(f'/r/{self.room.token}', HTTP_ACCEPT_LANGUAGE='fr-FR')
        word, animal = NodzUser.objects.get(visitor__room=self.room).username.split(' ', 1)
        self.assertEqual(word, 'Visiteur')
        self.assertIn(animal, [fr for fr, en in ANIMALS])
        self.client.logout()
        user_id = self.client.get('/guest/', HTTP_ACCEPT_LANGUAGE='en-GB').json()['userID']
        word, animal = NodzUser.objects.get(pk=user_id).username.split(' ', 1)  # plus de « Guest271 »
        self.assertEqual(word, 'Guest')
        self.assertIn(animal, [en for fr, en in ANIMALS])

    def test_the_read_link_enters_too(self):
        page = self.client.get(f'/r/{self.room.view_token}')
        self.assertContains(page, 'lecture seule')
        self.assertRedirects(self.enter(self.room.view_token), f'/universe?room={self.room.view_token}', fetch_redirect_response=False)

    def test_a_visitor_reads_but_never_writes(self):
        self.enter()
        self.assertTrue(self.client.get(f'/api/v1/toolbox/rooms/{self.room.token}').json()['visitor'])
        self.assertNotEqual(self.client.post('/loading/', json.dumps({'layer': 0}), content_type='application/json').status_code, 403)
        for path in ('/save-node/', '/delete/', '/api/v1/toolbox/rooms', '/api/v1/toolbox/gallery'):
            self.assertEqual(self.client.post(path, '{}', content_type='application/json').status_code, 403, path)
        self.assertEqual(self.client.get('/admin/').status_code, 403)

    def test_room_closed_then_reopened_retires_its_visitors(self):
        self.enter()
        visitor = NodzUser.objects.get(visitor__room=self.room)
        host = self.client_class()
        host.force_login(self.host)
        host.delete('/api/v1/toolbox/rooms')
        visitor.refresh_from_db()
        self.assertFalse(visitor.is_active)
        self.assertEqual(self.client.get('/api/v1/toolbox/dimensions').status_code, 401)  # sa session ne vaut plus
        host.post('/api/v1/toolbox/rooms', {}, content_type='application/json')
        self.assertFalse(NodzUser.objects.filter(pk=visitor.pk).exists())

    def test_a_visitor_enters_only_its_room(self):
        from asgiref.sync import async_to_sync
        from channels.routing import URLRouter
        from channels.testing import WebsocketCommunicator

        from nodzapp.routing import websocket_urlpatterns

        from .models import Room

        self.enter()
        visitor = NodzUser.objects.get(visitor__room=self.room)
        other = Room.objects.create(host=NodzUser.objects.create_user(email='autre@nodz.local', password='pw-123456'))

        async def knock(token):
            socket = WebsocketCommunicator(URLRouter(websocket_urlpatterns), f'/ws/room/{token}/')
            socket.scope['user'] = visitor
            accepted = (await socket.connect())[0]
            await socket.disconnect()
            return accepted

        self.assertTrue(async_to_sync(knock)(self.room.token))
        self.assertFalse(async_to_sync(knock)(other.token))


class TunnelTests(TransactionTestCase):
    """Nodz local ouvert au web (deploy/share.sh) : par le tunnel, la porte d'un salon ouvert et, en visiteur, ce salon ;
    rien d'autre, et jamais une page d'erreur détaillée."""

    TUNNEL = {'HTTP_CF_CONNECTING_IP': '203.0.113.9'}

    def setUp(self):
        from .models import Room

        self.host = NodzUser.objects.create_user(email='local@nodz.local', password='pw-123456', username='Local')
        self.room = Room.objects.create(host=self.host, name='Atelier')

    def test_only_the_room_is_reachable_through_the_tunnel(self):
        from django.test import override_settings

        with override_settings(NODZ_SHARE=True, NODZ_AUTOLOGIN=True, DEBUG=True):
            self.assertContains(self.client.get(f'/r/{self.room.token}', **self.TUNNEL), 'Atelier')
            for path in ('/login/', '/universe', '/admin/', '/api/v1/toolbox/rooms', '/healthz', '/r/inconnu'):
                response = self.client.get(path, **self.TUNNEL)
                self.assertEqual((response.status_code, response['Content-Type']), (404, 'text/plain; charset=utf-8'), path)
            self.assertNotIn('_auth_user_id', self.client.session)  # AutoLogin : jamais par le tunnel
            self.client.post(f'/r/{self.room.token}', **self.TUNNEL)
            self.assertEqual(self.client.get('/universe', **self.TUNNEL).status_code, 200)
            self.assertNotEqual(self.client.post('/loading/', json.dumps({'layer': 0}), content_type='application/json', **self.TUNNEL).status_code, 404)
            self.assertEqual(self.client.get(f'/api/v1/toolbox/rooms/{self.room.token}', **self.TUNNEL).status_code, 200)
            missing = self.client.get('/api/v1/inconnu', **self.TUNNEL)  # page 404 détaillée de DEBUG : remplacée
            self.assertEqual((missing.status_code, missing['Content-Type']), (404, 'text/plain; charset=utf-8'))
            self.assertEqual(self.client.post('/save-node/', '{}', content_type='application/json', **self.TUNNEL).status_code, 404)

    def test_without_the_tunnel_nothing_changes(self):
        from django.test import override_settings

        self.client.force_login(self.host)
        with override_settings(NODZ_SHARE=True):
            self.assertEqual(self.client.get('/api/v1/toolbox/rooms').status_code, 200)
        self.assertEqual(self.client.get('/api/v1/toolbox/rooms', **self.TUNNEL).status_code, 200)  # partage fermé


class ReferralTests(TestCase):
    """Parrainage : un filleul inscrit compte un point au parrain, une seule fois, jamais à soi-même ni par un compte
    invité ou ancien."""

    def setUp(self):
        self.sponsor = NodzUser.objects.create_user(email='parrain@nodz.local', password='pw-123456')
        self.friend = NodzUser.objects.create_user(email='filleul@nodz.local', password='pw-123456')
        self.client.force_login(self.friend)

    def refer(self, rid):
        return self.client.post('/referrer/', json.dumps([{'referrer': str(rid)}]), content_type='application/json')

    def test_a_signup_counts_once(self):
        self.assertEqual(self.refer(self.sponsor.id).status_code, 200)
        self.sponsor.refresh_from_db()
        self.assertEqual(self.sponsor.referree_points, 1)
        self.assertEqual(len(json.loads(self.sponsor.referrees)), 1)
        self.assertEqual(self.refer(self.sponsor.id).status_code, 400)  # un seul parrain par compte
        self.sponsor.refresh_from_db()
        self.assertEqual(self.sponsor.referree_points, 1)

    def test_refused_for_self_guest_or_old_account(self):
        self.assertEqual(self.refer(self.friend.id).status_code, 400)
        NodzUser.objects.filter(pk=self.friend.pk).update(date_joined=timezone.now() - timedelta(days=3))
        self.assertEqual(self.refer(self.sponsor.id).status_code, 400)
        guest = NodzUser.objects.create_user(email='guest42@nodz.com', password='pw-123456')
        self.client.force_login(guest)
        self.assertEqual(self.refer(self.sponsor.id).status_code, 400)
        self.sponsor.refresh_from_db()
        self.assertEqual(self.sponsor.referree_points, 0)

    def test_contact_form_is_kept_for_the_admin_and_mailed(self):
        from django.core import mail
        from nodzapp.models import ContactMessage

        with self.settings(CONTACT_EMAIL='contact@nodz.local'):
            r = self.client.post('/feedback', {'name': 'Ada', 'email': 'ada@example.com', 'message': 'Bonjour'})
        self.assertEqual(r.status_code, 302)
        self.assertEqual(ContactMessage.objects.get().email, 'ada@example.com')
        self.assertEqual(mail.outbox[-1].to, ['contact@nodz.local'])


class LanguageTests(TestCase):
    """Langue de l'interface : gardée sur le compte, donnée à la page (#log) et aux erreurs du serveur."""

    def setUp(self):
        self.user = NodzUser.objects.create_user(email='lang@nodz.local', password='pw-123456')
        self.client.force_login(self.user)

    def test_saved_on_the_account(self):
        self.client.post('/save-profile/', json.dumps({'language': 'en'}), content_type='application/json')
        self.user.refresh_from_db()
        self.assertEqual(self.user.language, 'en')
        self.client.post('/save-profile/', json.dumps({'language': 'de'}), content_type='application/json')
        self.user.refresh_from_db()
        self.assertEqual(self.user.language, '')  # langue inconnue : celle du navigateur

    def test_page_resumes_the_session_in_its_language(self):
        self.user.language = 'en'
        self.user.save()
        page = self.client.get('/universe').content.decode()
        self.assertIn('data-resume="1"', page)
        self.assertIn('data-lang="en"', page)

    def test_errors_follow_the_account_language(self):
        patch = lambda: self.client.patch('/api/v1/toolbox/dimensions', '{"pinned": "x"}', content_type='application/json').json()['error']
        self.assertEqual(patch(), 'pinned : liste de numéros de dimension')
        self.user.language = 'en'
        self.user.save()
        self.assertEqual(patch(), 'pinned: list of dimension numbers')
        from . import i18n
        self.assertEqual(i18n.error(self.user, 'salon fermé ou introuvable'), 'room closed or not found')
        self.assertEqual(i18n.error(self.user, 'message inconnu'), 'message inconnu')  # hors table : tel quel


class DemoTests(TestCase):
    """Univers de démonstration : posés après les dimensions existantes, portails des deux côtés, la vue y entre."""

    def setUp(self):
        from nodzapp.models import Layer, Node, Param

        self.user = NodzUser.objects.create_user(email='d@nodz.local', password='pw-123456')
        self.client.force_login(self.user)
        home = Layer.objects.create(user=self.user, layer_id=1, layer_name='Home')
        Param.objects.create(user=self.user, nodecounter=7, linkcounter=3, layercounter=1)
        self.node = Node.objects.create(user=self.user, node_id=5, layer=home, text_content='mien')

    def plant(self, key, lang='fr'):
        return self.client.post('/api/v1/toolbox/demos', json.dumps({'key': key, 'lang': lang}), content_type='application/json')

    def test_catalogue_and_empty_flag(self):
        data = self.client.get('/api/v1/toolbox/demos?lang=en').json()
        self.assertEqual([d['key'] for d in data['demos']], ['discover', 'novel', 'project', 'course', 'game', 'meeting', 'thesis', 'watch'])
        self.assertEqual(data['demos'][0]['name'], 'Discover Nodz')
        self.assertTrue(data['demos'][0]['preview']['nodes'])
        self.assertFalse(data['empty'])
        self.node.archive = True
        self.node.save()
        self.assertTrue(self.client.get('/api/v1/toolbox/demos').json()['empty'])

    def test_plant_creates_dimensions_portals_and_enters(self):
        from nodzapp.models import Layer, Link, Node, Param

        response = self.plant('novel')
        self.assertEqual(response.json(), {'layer': 2})
        self.assertEqual(list(Layer.objects.filter(user=self.user).order_by('layer_id').values_list('layer_name', flat=True)),
                         ['Home', 'Roman · Intrigue', 'Roman · Personnages', 'Roman · Monde'])
        new = Node.objects.filter(user=self.user, node_id__gt=7)
        self.assertEqual(Node.objects.filter(user=self.user, node_id__lte=7).count(), 1)  # rien d'écrasé
        nodes = {f'N-{n.node_id}': n for n in new}
        # Chaque portail pointe vers un node qui pointe en retour, dans l'autre dimension.
        portals = [(ref, json.loads(n.quantum)[0]) for ref, n in nodes.items() if json.loads(n.quantum)]
        self.assertEqual(len(portals), 4)
        for ref, target in portals:
            other = nodes[target['node']]
            self.assertEqual(str(other.layer.layer_id), target['layer'])
            self.assertEqual(json.loads(other.quantum)[0]['node'], ref)
        # Liens : enregistrés, et connus des deux nodes (links et siblings).
        for link in Link.objects.filter(user=self.user):
            self.assertIn(f'L-{link.link_id}', json.loads(nodes[link.linkA].links))
            self.assertIn(link.linkA, json.loads(nodes[link.linkB].siblings))
            self.assertGreater(link.link_id, 3)
        param = Param.objects.get(user=self.user)
        self.assertEqual((param.layer, param.layercounter), (2, 4))
        self.assertEqual(param.nodecounter, max(n.node_id for n in new))
        self.assertEqual(param.linkcounter, Link.objects.filter(user=self.user).count() + 3)
        self.assertEqual(self.plant('novel', 'en').json(), {'layer': 5})  # deux fois : à la suite
        self.assertTrue(Layer.objects.filter(user=self.user, layer_id=5, layer_name='Novel · Plot').exists())

    def test_unknown_demo(self):
        self.assertEqual(self.plant('nope').status_code, 400)


class MoveTests(TestCase):
    """Hyperspace : un node change de dimension, ses liens deviennent des portails, ses portails le suivent."""

    def setUp(self):
        from nodzapp.models import Layer, Link, Node

        self.user = NodzUser.objects.create_user(email='m@nodz.local', password='pw-123456')
        self.client.force_login(self.user)
        self.one = Layer.objects.create(user=self.user, layer_id=1, layer_name='Home')
        self.two = Layer.objects.create(user=self.user, layer_id=2, layer_name='Deux')
        self.three = Layer.objects.create(user=self.user, layer_id=3, layer_name='Trois')
        make = lambda i, layer, **f: Node.objects.create(user=self.user, node_id=i, layer=layer, **f)
        self.a = make(1, self.one, links='["L-1"]', siblings='["N-2"]', quantum='[{"node": "N-4", "layer": "3"}]')
        self.b = make(2, self.one, links='["L-1", "L-2"]', siblings='["N-1", "N-3"]')
        self.c = make(3, self.one, links='["L-2"]', siblings='["N-2"]')
        self.d = make(4, self.three, quantum='[{"node": "N-1", "layer": "1"}]')
        Link.objects.create(user=self.user, link_id=1, linkA='N-1', linkB='N-2', layer=self.one)
        Link.objects.create(user=self.user, link_id=2, linkA='N-2', linkB='N-3', layer=self.one)

    def move(self, **body):
        return self.client.post('/api/v1/toolbox/move', json.dumps(body), content_type='application/json')

    def test_links_become_portals_and_portals_follow(self):
        from nodzapp.models import Link, Node

        response = self.move(ref='N-1', layer=2, y=-140.5)
        self.assertEqual(response.json(), {'portals': [['N-1', 'N-2']]})
        get = lambda i: Node.objects.get(user=self.user, node_id=i)
        a, b, c, d = get(1), get(2), get(3), get(4)
        self.assertEqual((a.layer, a.y_coordinate), (self.two, -140.5))
        self.assertEqual((json.loads(a.links), json.loads(a.siblings)), ([], []))
        self.assertEqual(json.loads(a.quantum), [{'node': 'N-4', 'layer': '3'}, {'node': 'N-2', 'layer': '1'}])
        # L'ancien voisin : le lien en moins, le portail en plus ; l'autre lien de la dimension est intact.
        self.assertEqual((json.loads(b.links), json.loads(b.siblings)), (['L-2'], ['N-3']))
        self.assertEqual(json.loads(b.quantum), [{'node': 'N-1', 'layer': '2'}])
        self.assertEqual(json.loads(c.links), ['L-2'])
        self.assertEqual(json.loads(d.quantum), [{'node': 'N-1', 'layer': '2'}])
        self.assertEqual(dict(Link.objects.filter(user=self.user).values_list('link_id', 'archive')), {1: True, 2: False})

    def portal(self, **body):
        return self.client.post('/api/v1/toolbox/portal', json.dumps(body), content_type='application/json')

    def test_portal_between_two_dimensions(self):
        from nodzapp.models import Node

        get = lambda i: json.loads(Node.objects.get(user=self.user, node_id=i).quantum)
        self.assertEqual(self.portal(a='N-2', b='N-4').json(), {'made': True})
        self.assertEqual(get(2), [{'node': 'N-4', 'layer': '3'}])
        self.assertEqual(get(4), [{'node': 'N-1', 'layer': '1'}, {'node': 'N-2', 'layer': '1'}])
        self.assertEqual(self.portal(a='N-4', b='N-2').json(), {'made': False})  # déjà là : pas doublé
        self.assertEqual(get(2), [{'node': 'N-4', 'layer': '3'}])
        # Même dimension, node inconnu ou deux fois le même : refusé, rien n'est écrit.
        for body in ({'a': 'N-1', 'b': 'N-2'}, {'a': 'N-1', 'b': 'N-99'}, {'a': 'N-1', 'b': 'N-1'}, {'a': 'x', 'b': 'N-4'}):
            self.assertEqual(self.portal(**body).status_code, 400)
        self.assertEqual(get(1), [{'node': 'N-4', 'layer': '3'}])

    def test_refusals(self):
        self.assertEqual(self.move(ref='N-1', layer=1, y=0).status_code, 400)   # déjà là
        self.assertEqual(self.move(ref='N-1', layer=9, y=0).status_code, 400)   # dimension inconnue
        self.assertEqual(self.move(ref='N-99', layer=2, y=0).status_code, 400)
        self.assertEqual(self.move(ref='x', layer=2, y=0).status_code, 400)
        self.assertEqual(self.move(ref='N-1', layer=2, y='haut').status_code, 400)
        other = NodzUser.objects.create_user(email='o@nodz.local', password='pw-123456')
        self.client.force_login(other)
        self.assertEqual(self.move(ref='N-1', layer=2, y=0).status_code, 400)  # pas le sien


class GuestClaimTests(TestCase):
    """L'invité garde son univers : un rechargement le reprend, une adresse et un mot de passe en font son compte."""

    def guest(self):
        return NodzUser.objects.get(pk=self.client.get('/guest/').json()['userID'])

    def claim(self, **body):
        return self.client.post('/api/v1/toolbox/claim', json.dumps(body), content_type='application/json')

    def test_guest_again_reuses_the_open_guest(self):
        first = self.guest()
        self.assertEqual(self.guest().pk, first.pk)  # avant : un nouveau compte à chaque clic INVITÉ
        self.assertEqual(NodzUser.objects.count(), 1)

    def test_a_guest_becomes_an_account_keeping_its_nodes(self):
        from nodzapp.models import Layer, Node

        user = self.guest()
        Node.objects.create(user=user, node_id=1, layer=Layer.objects.get(user=user, layer_id=1), text_content='idée')
        response = self.claim(email='Moi@Exemple.fr', password='cerf-volant-42', name='Camille')
        self.assertEqual(response.status_code, 200)
        user.refresh_from_db()
        self.assertEqual((user.email, user.username), ('moi@exemple.fr', 'Camille'))
        self.assertEqual(Node.objects.filter(user=user).count(), 1)
        self.assertEqual(self.client.get('/api/v1/toolbox/dimensions').status_code, 200)  # la session continue
        self.client.logout()
        self.assertTrue(self.client.login(email='moi@exemple.fr', password='cerf-volant-42'))
        self.assertEqual(self.claim(email='autre@exemple.fr', password='cerf-volant-42').status_code, 403)  # plus invité

    def test_claim_refuses_taken_addresses_weak_passwords_and_real_accounts(self):
        NodzUser.objects.create_user(email='pris@exemple.fr', password='pw-123456', username='Pris')
        self.guest()
        self.assertEqual(self.claim(email='PRIS@exemple.fr', password='cerf-volant-42').status_code, 400)
        self.assertEqual(self.claim(email='libre@exemple.fr', password='1234').status_code, 400)
        self.assertEqual(self.claim(email='pas-une-adresse', password='cerf-volant-42').status_code, 400)
        self.client.logout()
        self.client.force_login(NodzUser.objects.get(email='pris@exemple.fr'))
        self.assertEqual(self.claim(email='x@exemple.fr', password='cerf-volant-42').status_code, 403)


class PublicLinkTests(TestCase):
    """Lien public d'une dimension (public.py) : tout le monde la lit, sans compte ; Remixer la copie chez soi ; un lien
    retiré ne mène plus nulle part ; rien ne s'écrit chez l'auteur."""

    def setUp(self):
        from nodzapp.models import Layer, Link, Node

        self.author = NodzUser.objects.create_user(email='auteur@nodz.local', password='pw-123456', username='Auteur')
        Layer.objects.create(user=self.author, layer_id=1, layer_name='Home')
        self.layer = Layer.objects.create(user=self.author, layer_id=2, layer_name='Voyage')
        Node.objects.create(user=self.author, node_id=7, layer=self.layer, text_content='<b>Kyoto</b><script>alert(1)</script>',
                            color='#b89af2', shape='square', radius=90, quantum='[{"node": "N-1", "layer": "1"}]',
                            notification='2027-01-01', canvas_content='[{"type": "path", "points": [{"x": 1, "y": 2}]}, {"type": "x"}]')
        Node.objects.create(user=self.author, node_id=8, layer=self.layer, text_content='<img src=x onerror=alert(1)>Nara',
                            image_content='javascript:alert(1)', color='red;x')
        Node.objects.create(user=self.author, node_id=9, layer=self.layer, text_content='archivé', archive=True)
        Link.objects.create(user=self.author, link_id=3, linkA='N-7', linkB='N-8', layer=self.layer)
        Link.objects.create(user=self.author, link_id=4, linkA='N-7', linkB='N-9', layer=self.layer)  # vers un node archivé
        self.client.force_login(self.author)
        self.token = self.client.post('/api/v1/toolbox/public', json.dumps({'layer': 2}), content_type='application/json').json()['token']
        self.client.logout()

    def test_the_owner_publishes_and_revokes(self):
        self.assertGreaterEqual(len(self.token), 40)
        self.client.force_login(self.author)
        again = self.client.post('/api/v1/toolbox/public', json.dumps({'layer': 2}), content_type='application/json').json()['token']
        self.assertEqual(again, self.token)  # un seul lien ouvert par dimension
        self.assertEqual(self.client.get('/api/v1/toolbox/public?layer=2').json()['token'], self.token)
        self.assertEqual(self.client.post('/api/v1/toolbox/public', json.dumps({'layer': 5}), content_type='application/json').status_code, 404)
        self.assertIsNone(self.client.delete('/api/v1/toolbox/public?layer=2').json()['token'])
        self.client.logout()
        self.assertEqual(self.client.get(f'/p/{self.token}').status_code, 404)
        self.assertEqual(self.client.post(f'/p/{self.token}/remix').status_code, 404)

    def test_anyone_reads_a_clean_page(self):
        page = self.client.get(f'/p/{self.token}')
        self.assertEqual(page.status_code, 200)
        self.assertContains(page, 'Voyage')
        self.assertContains(page, 'Auteur')
        self.assertIn("script-src 'self'", page['Content-Security-Policy'])
        data = page.context['data']
        self.assertEqual([n['id'] for n in data['nodes']], [7, 8])  # le node archivé n'est pas montré
        self.assertEqual(data['links'], [(7, 8)])
        self.assertEqual(data['nodes'][0]['text'], '<b>Kyoto</b>')
        self.assertEqual((data['nodes'][1]['text'], data['nodes'][1]['image'], data['nodes'][1]['color']), ('Nara', '', '#33FF99'))
        self.assertNotIn('alert', page.content.decode())
        self.assertEqual(self.client.get('/p/inconnu').status_code, 404)

    def test_remix_copies_into_a_new_guest_universe(self):
        from nodzapp.models import Layer, Link, Node, Param

        response = self.client.post(f'/p/{self.token}/remix')
        self.assertRedirects(response, '/universe', fetch_redirect_response=False)
        guest = NodzUser.objects.exclude(pk=self.author.pk).get()
        self.assertRegex(guest.email, r'^guest\d+@nodz\.com$')  # un invité, qu'il pourra garder
        layer = Layer.objects.get(user=guest, layer_name='Voyage')
        self.assertEqual(Param.objects.get(user=guest).layer, layer.layer_id)
        nodes = list(Node.objects.filter(user=guest, layer=layer).order_by('node_id'))
        self.assertEqual([n.text_content for n in nodes], ['<b>Kyoto</b>', 'Nara'])
        self.assertEqual((nodes[0].quantum, nodes[0].notification, nodes[1].image_content.name), ('[]', '', ''))
        self.assertEqual(json.loads(nodes[0].canvas_content), [{'type': 'path', 'points': [{'x': 1, 'y': 2}]}])
        link = Link.objects.get(user=guest)
        self.assertEqual((link.linkA, link.linkB), (f'N-{nodes[0].node_id}', f'N-{nodes[1].node_id}'))
        self.assertEqual(json.loads(nodes[0].links), [f'L-{link.link_id}'])
        self.assertEqual(Node.objects.filter(user=self.author).count(), 3)  # rien ne bouge chez l'auteur

    def test_remix_lands_after_ones_own_dimensions(self):
        from nodzapp.models import Layer, Node

        reader = NodzUser.objects.create_user(email='lectrice@nodz.local', password='pw-123456')
        home = Layer.objects.create(user=reader, layer_id=1, layer_name='Home')
        Node.objects.create(user=reader, node_id=1, layer=home)
        self.client.force_login(reader)
        self.client.post(f'/p/{self.token}/remix')
        self.client.post(f'/p/{self.token}/remix')  # deux fois : deux copies, numéros distincts
        self.assertEqual(sorted(Layer.objects.filter(user=reader).values_list('layer_id', flat=True)), [1, 2, 3])
        self.assertEqual(sorted(Node.objects.filter(user=reader).values_list('node_id', flat=True)), [1, 2, 3, 4, 5])

    def test_no_write_on_someone_elses_link(self):
        other = NodzUser.objects.create_user(email='autre@nodz.local', password='pw-123456')
        self.client.force_login(other)
        self.assertEqual(self.client.delete('/api/v1/toolbox/public?layer=2').status_code, 404)  # pas sa dimension
        self.assertEqual(self.client.get(f'/p/{self.token}').status_code, 200)  # le lien vaut toujours
        with override_settings(NODZ_PRIVATE=True):
            self.client.logout()
            self.assertEqual(self.client.post(f'/p/{self.token}/remix').status_code, 404)  # Nodz privé : pas d'invité
        self.assertEqual(self.client.get(f'/p/{self.token}/remix').status_code, 405)

    def test_through_the_tunnel_the_page_only(self):
        with override_settings(NODZ_SHARE=True, DEBUG=True):
            self.assertEqual(self.client.get(f'/p/{self.token}', HTTP_CF_CONNECTING_IP='203.0.113.9').status_code, 200)
            self.assertEqual(self.client.post(f'/p/{self.token}/remix', HTTP_CF_CONNECTING_IP='203.0.113.9').status_code, 404)
            self.assertEqual(self.client.get('/p/inconnu', HTTP_CF_CONNECTING_IP='203.0.113.9').status_code, 404)


class SanitizeTests(TestCase):
    def test_only_nodz_formatting_survives(self):
        from .sanitize import clean

        self.assertEqual(clean('<b>ok</b><script>alert(1)</script>x'), '<b>ok</b>x')
        self.assertEqual(clean('<a href="javascript:alert(1)" onclick="x">l</a>'), '<a target="_blank" rel="noopener noreferrer">l</a>')
        self.assertEqual(clean('<a href="https://nodz.app">w</a>'), '<a href="https://nodz.app" target="_blank" rel="noopener noreferrer">w</a>')
        self.assertEqual(clean('<div style="color:red">r</div><div style="background:url(x)">u</div>'), '<div style="color:red">r</div><div>u</div>')
        self.assertEqual(clean('<svg><script>a</script><b>no</b></svg>yes<p>open <i>it'), 'yes<p>open <i>it</i></p>')
        self.assertEqual(clean('&lt;code&gt; &amp; <img src=x onerror=alert(1)>'), '&lt;code&gt; &amp; ')
        self.assertEqual(clean(None), '')


class MetricsTests(TestCase):
    """Métriques anonymes (metrics.py) : gestes connus seulement, additionnés par jour, rien qui désigne quelqu'un."""

    def setUp(self):
        self.user = NodzUser.objects.create_user(email='m@nodz.local', password='pw-123456')
        self.client.force_login(self.user)

    def send(self, path, body):
        return self.client.post(f'/api/v1/toolbox/{path}', json.dumps(body), content_type='application/json')

    def test_known_gestures_add_up_per_day(self):
        from .models import DailyCount

        self.send('metrics', {'counts': {'node': 3, 'link': 1, 'pirate': 9, 'search': 'x', 'export': -2}})
        self.send('metrics', {'counts': {'node': 2, 'link': 10 ** 6}})
        self.assertEqual(dict(DailyCount.objects.values_list('event', 'count')), {'node': 5, 'link': 501})  # 500 au plus par envoi
        self.assertEqual({f.name for f in DailyCount._meta.get_fields()}, {'id', 'day', 'event', 'count'})  # ni compte, ni adresse
        self.client.logout()
        self.assertEqual(self.send('metrics', {'counts': {'node': 1}}).status_code, 401)

    def test_an_error_loses_what_it_quotes(self):
        from . import metrics
        from .models import JsError

        message = 'SyntaxError: Unexpected token \'h\', "hello marie@exemple.fr" is not valid JSON at https://nodz.app/x?u=1 id 123456'
        self.send('jserror', {'message': message, 'source': 'http://localhost:8001/static/js/LSD.js?v=3', 'line': '425'})
        self.send('jserror', {'message': message, 'source': 'http://localhost:8001/static/js/LSD.js?v=3', 'line': 425})
        error = JsError.objects.get()
        self.assertEqual((error.key, error.count), ('LSD.js:425 SyntaxError: Unexpected token …, … is not valid JSON at … id …', 2))
        with mock.patch.object(metrics, 'ERRORS_PER_DAY', 1):
            self.send('jserror', {'message': 'autre', 'source': 'a.js', 'line': 1})
        self.assertEqual(JsError.objects.count(), 1)  # plafond du jour atteint

    def test_server_side_gestures_count_too(self):
        from nodzapp.models import Layer

        from .models import DailyCount

        Layer.objects.create(user=self.user, layer_id=1, layer_name='Home')
        self.client.get('/api/v1/toolbox/search?q=kyoto')
        self.client.get('/api/v1/toolbox/search?q=')
        token = self.send('public', {'layer': 1}).json()['token']
        self.send('public', {'layer': 1})  # le même lien : pas une publication de plus
        self.client.logout()
        self.client.post(f'/p/{token}/remix')  # un invité créé, puis la copie
        self.assertEqual(dict(DailyCount.objects.values_list('event', 'count')), {'search': 1, 'publish': 1, 'guest': 1, 'remix': 1})

    def test_only_staff_reads_the_usage(self):
        self.send('metrics', {'counts': {'session': 2}})
        self.send('jserror', {'message': 'boom', 'source': 'http://x/static/gardien/nodebar.js', 'line': 7})
        self.assertEqual(self.client.get('/api/v1/toolbox/admin/usage').status_code, 403)
        self.user.is_staff = True
        self.user.save()
        data = self.client.get('/api/v1/toolbox/admin/usage').json()
        self.assertEqual(len(data['days']), 14)
        self.assertEqual(data['events']['session'], {data['days'][0]: 2})
        self.assertEqual(data['errors'][0]['key'], 'nodebar.js:7 boom')
