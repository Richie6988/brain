import json
import os
import tempfile
from io import StringIO
from unittest import mock

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings

from nodzapp.models import Layer, NodzUser, Param


class BootstrapCommandTests(TestCase):
    def run_bootstrap(self, *args):
        call_command('bootstrap', *args, stdout=StringIO())

    def test_existing_account_becomes_admin(self):
        NodzUser.objects.create_user(email='b@nodz.local', password='x')
        self.run_bootstrap('--email', 'b@nodz.local')
        user = NodzUser.objects.get(email='b@nodz.local')
        self.assertTrue(user.is_staff and user.is_superuser)
        self.assertTrue(user.check_password('x'))

    def test_creates_local_user_with_param_and_home_layer(self):
        self.run_bootstrap('--email', 'a@nodz.local', '--password', 'pw-123456')
        user = NodzUser.objects.get(email='a@nodz.local')
        self.assertTrue(user.check_password('pw-123456'))
        self.assertTrue(user.is_superuser)
        self.assertEqual(Param.objects.filter(user=user).count(), 1)
        self.assertEqual(Layer.objects.get(user=user, layer_id=1).layer_name, 'Home')

    def test_is_idempotent(self):
        self.run_bootstrap('--email', 'a@nodz.local', '--password', 'pw-123456')
        self.run_bootstrap('--email', 'a@nodz.local')
        self.assertEqual(NodzUser.objects.count(), 1)
        self.assertEqual(Param.objects.count(), 1)
        self.assertEqual(Layer.objects.count(), 1)
        self.assertTrue(NodzUser.objects.get().check_password('pw-123456'))


class Phase1FixesTests(TestCase):
    def setUp(self):
        call_command('bootstrap', '--email', 'a@nodz.local', '--password', 'pw-123456', stdout=StringIO())
        self.user = NodzUser.objects.get(email='a@nodz.local')

    def test_node_created_at_is_not_overwritten_on_save(self):
        from nodzapp.models import Node

        node = Node.objects.create(user=self.user, layer=Layer.objects.get(user=self.user))
        created = node.created_at
        node.text_content = 'edit'
        node.save()
        node.refresh_from_db()
        self.assertEqual(node.created_at, created)

    def test_validation_code_endpoints_require_csrf(self):
        from django.test import Client

        client = Client(enforce_csrf_checks=True)
        for url in ('/send-validation-code/', '/verify-validation-code/'):
            self.assertEqual(client.post(url, {'email': 'x@y.z'}).status_code, 403)

    def test_templates_use_absolute_static_urls(self):
        for url in ('/', '/universe', '/terms', '/privacy'):
            html = self.client.get(url).content.decode()
            self.assertNotRegex(html, r'(src|href)="static\\', url)

    def test_login_redirects_to_universe(self):
        response = self.client.post('/login/', {'username': 'a@nodz.local', 'password': 'pw-123456'})
        self.assertRedirects(response, '/universe', fetch_redirect_response=False)


class DeploymentTests(TestCase):
    def test_healthz(self):
        response = self.client.get('/healthz')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {'status': 'ok'})

    def test_universe_exposes_url_prefix_and_loads_base_js_first(self):
        html = self.client.get('/universe').content.decode()
        self.assertIn('data-base=""', html)
        self.assertLess(html.index('js/base.js'), html.index('js/colorWheel.js'))

    def test_cookies_do_not_collide_with_paintit(self):
        response = self.client.get('/login/')
        self.assertIn('nodz_csrftoken', response.cookies)
        self.assertNotIn('csrftoken', response.cookies)


class UniverseSessionTests(TestCase):
    def test_opening_universe_keeps_the_session(self):
        user = NodzUser.objects.create_user(email='s@nodz.local', password='x')
        self.client.force_login(user)
        self.assertEqual(self.client.get('/universe').status_code, 200)  # un autre onglet, un rechargement
        self.assertEqual(self.client.get('/api/v1/toolbox/dimensions').status_code, 200)


class PrivateModeTests(TestCase):
    """NODZ_PRIVATE=1 : ni invité, ni inscription, ni parrainage ; seul le compte de `bootstrap` se connecte."""

    @override_settings(NODZ_PRIVATE=True)
    def test_private_closes_guest_register_and_referral(self):
        user = NodzUser.objects.create_user(email='p@nodz.local', password='x')
        self.assertEqual(self.client.get('/guest/').status_code, 403)
        self.assertEqual(self.client.post('/register/', {'username': 'a', 'email': 'a@b.c'}).status_code, 403)
        self.assertEqual(self.client.get(f'/universe/r-{user.id}/').status_code, 403)
        self.assertEqual(NodzUser.objects.count(), 1)

    @override_settings(NODZ_PRIVATE=True)
    def test_private_hides_guest_and_register(self):
        self.assertContains(self.client.get('/universe'), 'data-private="1"')
        login = self.client.get('/login/')
        self.assertContains(login, 'id="loginForm"')
        self.assertNotContains(login, 'id="registerForm"')
        self.assertNotContains(login, 'id="toggle"')

    def test_open_by_default(self):
        self.assertContains(self.client.get('/universe'), 'data-private=""')
        self.assertContains(self.client.get('/login/'), 'id="registerForm"')
        self.assertEqual(self.client.get('/guest/').status_code, 200)


@mock.patch.dict(os.environ, {'NODZ_LOCAL_EMAIL': 'moi@nodz.local'})
class AutoLoginTests(TestCase):
    """NODZ_AUTOLOGIN=1 (PC, deploy/local.sh) : le poste lui-même entre sans connexion sur le compte local."""

    def setUp(self):
        self.user = NodzUser.objects.create_user(email='moi@nodz.local', password='x')

    def logged(self, **meta):
        self.client.get('/universe', **meta)
        return self.client.session.get('_auth_user_id') == str(self.user.id)

    @override_settings(NODZ_AUTOLOGIN=True)
    def test_local_request_is_logged_in(self):
        response = self.client.get('/universe')
        self.assertContains(response, 'data-auto="1"')
        self.assertContains(response, 'data-resume="1"')
        self.assertTrue(self.logged())

    @override_settings(NODZ_AUTOLOGIN=True)
    def test_never_from_elsewhere_or_behind_a_proxy(self):
        self.assertFalse(self.logged(REMOTE_ADDR='192.168.1.20'))
        self.assertFalse(self.logged(HTTP_X_FORWARDED_FOR='203.0.113.5'))

    def test_off_by_default(self):
        self.assertContains(self.client.get('/universe'), 'data-auto=""')
        self.assertFalse(self.logged())


@override_settings(MEDIA_ROOT=tempfile.mkdtemp())
class FileTests(TestCase):
    # Le navigateur dessine l'aperçu (gardien/documents.js) : le serveur rend le fichier d'origine, sans conversion.
    def setUp(self):
        self.client.force_login(NodzUser.objects.create_user(email='f@nodz.local', password='x'))

    def upload(self, name, body):
        with mock.patch('nodzapp.views.threading.Thread') as thread:  # le texte pour la recherche est lu à part
            response = self.client.post('/upload-file/', {'file': SimpleUploadedFile(name, body), 'fileName': name, 'nodeID': 7, 'layer': 1})
        thread.assert_called_once()
        return response

    def load(self, name):
        return self.client.post('/load-file/', json.dumps({'nodeID': 7, 'fileName': name}), content_type='application/json')

    def test_office_file_comes_back_as_sent(self):
        body = b'PK\x03\x04 classeur'
        self.assertEqual(b''.join(self.upload('ventes.xlsx', body).streaming_content), body)
        response = self.load('ventes.xlsx')  # avant : 500 (aperçu jamais enregistré pour un classeur)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(b''.join(response.streaming_content), body)

    def test_pdf_keeps_its_type(self):
        self.upload('rapport.pdf', b'%PDF-1.4 rapport')
        self.assertEqual(self.load('rapport.pdf')['Content-Type'], 'application/pdf')

    def test_unknown_file_is_404(self):
        self.assertEqual(self.load('absent.docx').status_code, 404)

    def test_pasted_node_shares_the_original_file(self):
        self.upload('rapport.pdf', b'%PDF-1.4 rapport')
        node = {'id': 8, 'x': 0, 'y': 0, 'type': 'file', 'color': '#33FF99', 'shape': 'circle', 'likes': '0', 'radius': 60, 'ratio': 0,
                'layer': 1, 'textContent': '', 'imgContent': '', 'canvasContent': '[]', 'links': '[]', 'siblings': '[]', 'quantum': '[]',
                'fileName': 'rapport.pdf', 'file': 'N-7', 'notification': '', 'lock': '0'}
        self.client.post('/save-node/', json.dumps([node]), content_type='application/json')
        response = self.client.post('/load-file/', json.dumps({'nodeID': 8, 'fileName': 'rapport.pdf'}), content_type='application/json')
        self.assertEqual(response.status_code, 200)  # avant : 404 au rechargement, le collé n'avait pas de fichier
        self.assertEqual(b''.join(response.streaming_content), b'%PDF-1.4 rapport')


    def test_file_sent_during_a_save_is_kept(self):
        # Dépôt sur la toile : la sauvegarde du nouveau node et l'envoi de son fichier se croisent.
        from nodzapp.models import Node

        node = {'id': 9, 'x': 0, 'y': 0, 'type': 'file', 'color': '#33FF99', 'shape': 'circle', 'likes': '0', 'radius': 60, 'ratio': 0,
                'layer': 1, 'textContent': '', 'imgContent': '', 'canvasContent': '[]', 'links': '[]', 'siblings': '[]', 'quantum': '[]',
                'fileName': 'note.docx', 'file': '', 'notification': '', 'lock': '0'}
        get = Layer.objects.get

        def upload_meanwhile(**keys):
            Node.objects.filter(node_id=9).update(file='uploads/1/1/note.docx')
            return get(**keys)
        with mock.patch.object(Layer.objects, 'get', side_effect=upload_meanwhile):
            self.client.post('/save-node/', json.dumps([node]), content_type='application/json')
        self.assertEqual(Node.objects.get(node_id=9).file.name, 'uploads/1/1/note.docx')  # avant : effacé par la sauvegarde

class LayerDeleteTests(TestCase):
    def setUp(self):
        call_command('bootstrap', '--email', 'l@nodz.local', '--password', 'pw-123456', stdout=StringIO())
        self.user = NodzUser.objects.get(email='l@nodz.local')
        self.client.force_login(self.user)
        Layer.objects.create(user=self.user, layer_id=2, layer_name='Projet')
        Param.objects.filter(user=self.user).update(layer=2)  # on est dans la dimension 2

    def test_deleting_the_open_dimension_reopens_home(self):
        self.client.post('/delete-layer/', json.dumps([{'layerid': 2, 'layername': 'Projet'}]), content_type='application/json')
        self.assertEqual(Param.objects.get(user=self.user).layer, 1)
        response = self.client.post('/loading/', json.dumps({'layer': 0}), content_type='application/json')
        self.assertEqual(response.status_code, 200)  # avant : 500 à la connexion suivante

    def test_login_survives_a_missing_last_dimension(self):
        Layer.objects.filter(user=self.user, layer_id=2).delete()  # compte déjà dans cet état
        response = self.client.post('/loading/', json.dumps({'layer': 0}), content_type='application/json')
        self.assertEqual(response.status_code, 200)

    def portal(self, layer_id):
        from nodzapp.models import Node
        home = Layer.objects.get(user=self.user, layer_id=1)
        return Node.objects.create(user=self.user, node_id=7, layer=home, quantum=json.dumps([{'node': 'N-7', 'layer': str(layer_id)}]))

    def test_deleting_a_dimension_closes_the_portals_to_it(self):
        tunnel = self.portal(2)
        self.client.post('/delete-layer/', json.dumps([{'layerid': 2, 'layername': 'Projet'}]), content_type='application/json')
        tunnel.refresh_from_db()
        self.assertEqual(json.loads(tunnel.quantum), [])  # avant : le portail restait et son clic faisait un 500

    def test_opening_a_missing_dimension_is_a_404(self):
        response = self.client.post('/loading/', json.dumps({'layer': 99}), content_type='application/json')
        self.assertEqual(response.status_code, 404)

    def test_dead_portals_are_not_sent(self):
        tunnel = self.portal(42)  # dimension qui n'existe pas (base déjà abîmée)
        response = self.client.post('/loading/', json.dumps({'layer': 1}), content_type='application/json')
        sent = [n for n in response.json()['nodes'] if n['node_id'] == 7]
        self.assertEqual(sent[0]['quantum'], '[]')
        tunnel.refresh_from_db()
        self.assertIn('42', tunnel.quantum)  # rien n'est écrit en base à la lecture
