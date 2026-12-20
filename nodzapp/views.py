from django.shortcuts import render, HttpResponse
from nodzapp.models import NodzUser, Param, Layer, Node, Link, Template, Feedback, ContactMessage
from django.contrib.auth.views import LoginView
from django.contrib.auth.decorators import login_required
import re
import html
from django.shortcuts import render, redirect
from django.urls import reverse
from django.db.models import Max


# Create your views here.
def home(request):
    return render(request, "home.html")


from django.views.decorators.csrf import csrf_protect
from django.contrib.auth import authenticate, login
from django.contrib.auth.hashers import check_password


@csrf_protect
def checklogin(request):
    if request.method == 'POST':
        # Retrieve email and password from the POST request
        email = request.POST.get('email')
        password = request.POST.get('password')       

        if email and password:
            try:
                # Retrieve user object by email
                user = NodzUser.objects.get(email=email)
                
                # Check if the submitted password matches the hashed password
                if check_password(password, user.password):
                    # Passwords match, proceed with login
                    authenticated_user = authenticate(request, email=email, password=password)
                    
                    if authenticated_user is not None:
                        # User is authenticated, log them in
                        login(request, authenticated_user)                       
                        return HttpResponse(authenticated_user.id)
                    else:
                        # Authentication failed
                        return HttpResponse('Invalid email or password')
                else:
                    # Passwords don't match
                    return HttpResponse('Invalid email or password')
            except NodzUser.DoesNotExist:
                # User does not exist
                return HttpResponse('Invalid email or password')
        else:
            # Email or password not provided
            return HttpResponse('Email and password are required')
    else:
        # Method other than POST not allowed
        return HttpResponse('Method not allowed')


class LoginView(LoginView):
    template_name = 'registration/login.html'

import random
import string


def closed():
    """Nodz privé (NODZ_PRIVATE) : invité, inscription et parrainage sont fermés."""
    return JsonResponse({'error': 'Nodz privé'}, status=403)


def guest(request):
    if settings.NODZ_PRIVATE:
        return closed()
    if request.method == 'GET':  
        # Un invité déjà ouvert dans ce navigateur le reste : INVITÉ ne crée pas un deuxième compte vide (son travail
        # serait perdu de vue).
        if request.user.is_authenticated and GUEST.match(request.user.email or ''):
            return JsonResponse({'userID': request.user.id, 'userName': request.user.username}, status=200)
        try:
            # Generate a random password
            password = ''.join(random.choices(string.ascii_letters + string.digits, k=8))
             # Set the guest username and email
            last_user = NodzUser.objects.latest('id') if NodzUser.objects.exists() else None
            guest_id = last_user.id + 1 if last_user else 1
            from toolbox.names import english_request, friendly
            username = friendly('guest', english_request(request))  # « Invité Renard », pas « Guest271 »
            email = f'guest{guest_id}@nodz.com'
            
            # Create a new instance of NodzUser with a random username and email
            new_user = NodzUser.objects.create_user(username=username, email=email, password=password)

            # Authenticate the newly created user
            authenticated_user = authenticate(request, email=email, password=password)
            if authenticated_user is not None:
                # Log in the user
                login(request, authenticated_user)
                Param.objects.create(user=authenticated_user)
                Layer.objects.create(user=authenticated_user, layer_id=1, layer_name="Home")

                # Return the user's ID as the response
                return JsonResponse({'userID': authenticated_user.id,'userName': username}, status=200)
            
            else:
                return JsonResponse({'error': 'Authentication failed.'}, status=401)
        
        except Exception as e:
            return JsonResponse({'error': str(e)}, status=500)
    
    else:
        return JsonResponse({'error': 'Invalid request method.'}, status=400)
           

################ SET NEW PASSWORD ################
from django.contrib.auth.decorators import login_required
from django.http import JsonResponse

@login_required
def set_password(request):
    if request.method == 'POST':
        new_password = request.POST.get('new_password')
        confirm_password = request.POST.get('confirm_password')

        # Check if passwords match
        if new_password != confirm_password:
            return JsonResponse({'error': 'Passwords do not match'}, status=400)

        # Set the new password for the logged-in user
        try:
            request.user.set_password(new_password)
            request.user.save()
            return JsonResponse({'message': 'Password updated successfully'}, status=200)
        except Exception as e:
            return JsonResponse({'error': str(e)}, status=500)

    else:
        return JsonResponse({'error': 'Invalid request method.'}, status=400)


################ REGISTER ################

from django.core.validators import validate_email
from django.core.exceptions import ValidationError
from django.contrib.auth.hashers import make_password

def register(request):
    if settings.NODZ_PRIVATE:
        return closed()
    if request.method == 'POST':
        pseudo = request.POST.get('username')
        email = request.POST.get('email')
        birthdate = request.POST.get('birthdate')
        password1 = request.POST.get('password1')
        password2 = request.POST.get('password2')

        if all([pseudo, email, birthdate, password1, password2]):
            try:
                validate_email(email)
            except ValidationError:
                return HttpResponse('Invalid email format')

            if password1 == password2:
                hashed_password = make_password(password1)

                # Handle user update if they previously used the platform without full registration
                print(f"Request user: {request.user}")
                print(f"Request user ID: {request.user.id}")
                print(f"Is authenticated: {request.user.is_authenticated}")
                if NodzUser.objects.filter(id=request.user.id).exists():
                    user = NodzUser.objects.get(id=request.user.id)
                    user.username = pseudo
                    user.email = email
                    user.birthdate = birthdate
                    user.password = hashed_password
                    user.save()

                    # Re-authenticate the user to update session
                    authenticated_user = authenticate(request, email=email, password=password1)
                    login(request, authenticated_user)
                    return HttpResponse('Saved')

                else:
                    # Direct registration for brand-new users
                    if NodzUser.objects.filter(email=email).exists():
                        return HttpResponse("This email is already used")

                    # Create the user account
                    new_user = NodzUser.objects.create(
                        username=pseudo,
                        email=email,
                        birthdate=birthdate,
                        password=hashed_password
                    )

                    authenticated_user = authenticate(request, email=email, password=password1)
                    if authenticated_user:
                        login(request, authenticated_user)
                        Layer.objects.create(user=authenticated_user, layer_id=1, layer_name="Home")
                        return HttpResponse(authenticated_user.id)
                    else:
                        return JsonResponse({'error': 'Authentication failed.'}, status=401)
            else:
                return HttpResponse("Password mismatch")
        else:
            return HttpResponse('All fields are required')

        
############################## FORGOT PASSWORD ##############################

def forgot_password(request):

    return render(request, 'registration/forgot_password.html')


from django.core.mail import send_mail
from django.shortcuts import render
from django.conf import settings
from .forms import ContactForm
from django.contrib import messages

def new_password(request):
    if request.method == 'POST':
        form = ContactForm(request.POST)
        if form.is_valid():
            # Get form data
            name = form.cleaned_data['name']
            email = form.cleaned_data['email']
            message = form.cleaned_data['message']

            # Send email
            try:
                send_mail(
                    f"New Contact Form Message from {name}",
                    f"Name: {name}\nEmail: {email}\nMessage: {message}",
                    settings.DEFAULT_FROM_EMAIL,
                    ['recipient-email@example.com'],  # Change this to your own email address
                    fail_silently=False,
                )
                messages.success(request, "Your message has been sent successfully!")
                return redirect('contact')
            except Exception as e:
                messages.error(request, f"Error: {e}")
        else:
            messages.error(request, "There was an error with your form.")
    else:
        form = ContactForm()

    return render(request, 'contact.html', {'form': form})

############################## USER IP/COUNTRY ##############################

from django.contrib.auth.signals import user_logged_in
from django.dispatch import receiver
import geoip2.database

GEOIP_DB_PATH = './GeoLite2-Country.mmdb'

@receiver(user_logged_in)
def capture_ip_country(sender, request, user, **kwargs):
    ip = get_client_ip(request)
    country = get_country_from_ip(ip)
    print(ip,country)
    # Update the user model
    user.ip_address = ip
    user.country = country
    user.save()

def get_client_ip(request):
    """Retrieve the client's IP address."""
    x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
    if x_forwarded_for:
        ip = x_forwarded_for.split(',')[0]
    else:
        ip = request.META.get('REMOTE_ADDR')
    return ip

def get_country_from_ip(ip):
    # Handle local IPs
    if ip in ['127.0.0.1', '::1']:
        return 'Local'  # Placeholder country code
    """Retrieve the country from the IP address."""
    try:
        with geoip2.database.Reader(GEOIP_DB_PATH) as reader:
            response = reader.country(ip)
            return response.country.iso_code
    except Exception:
        return None

############################## LAYERS GESTION ##############################

from django.http import JsonResponse
from nodzapp.models import Node, Link
from django.utils import timezone

import json
import logging

# Get an instance of a logger
logger = logging.getLogger(__name__)

@login_required
def save_layers(request):
    if request.method == 'POST':
        user = request.user
        try:
            json_data = json.loads(request.body)
            logger.debug(f'Received JSON data: {json_data}')  # Log the JSON data
    
        except json.JSONDecodeError:
            return JsonResponse({'error': 'Invalid JSON data'}, status=400)

        # Save data to the database
        for group_data in json_data:
            if 'layerid' in group_data:
                layer, created = Layer.objects.get_or_create(user=user,layer_id = group_data['layerid'])
                layer = Layer.objects.filter(user=user,layer_id = group_data['layerid'])
                layer.update(
                    layer_id = group_data['layerid'],
                    layer_name = group_data['layername'],
                )
            else:
                Param.objects.get_or_create(user=user)
                param = Param.objects.filter(user=user)
                param.update(
                    layer=group_data['layer'],
                    layercounter=group_data['layercounter'],
                )
        return JsonResponse({'message': 'Layer elements saved successfully.'})
    else:
        return JsonResponse({'error': 'Invalid request method.'}, status=400)


import shutil

@login_required
def delete_account(request):
    if request.method == 'POST':
        user = request.user
        # CHECK FOR FILES TO REMOVE
        user_folder = str(user.id)  # Folder based on user ID             
        # Construct the full path to the folder to delete
        folder_path = os.path.join(settings.BASE_DIR, 'nodzapp','media', 'uploads', user_folder)
        # Check if the folder exists
        if os.path.exists(folder_path):
            # Delete the folder and all its contents (subdirectories and files)
            shutil.rmtree(folder_path)  
            print("Userdata deleted successfully.")
        else:
            print("Userdata does not exist.")

        deleted, _ = NodzUser.objects.filter(id=user.id).delete()   

        return JsonResponse({'message': 'Account successfully deleted.'})

def portal_target(quantum):
    """Dimension visée par un portail (quantum = [{"node": "N-x", "layer": "n"}]), ou None."""
    try:
        data = json.loads(quantum) if quantum else []
    except (TypeError, ValueError):
        return None
    if isinstance(data, list) and data and isinstance(data[0], dict) and data[0].get('layer') not in (None, ''):
        return str(data[0]['layer'])
    return None


def without_dead_portals(nodes, user):
    """Les nodes à envoyer, sans les portails vers une dimension qui n'existe plus (rien n'est écrit en base)."""
    existing = {str(n) for n in Layer.objects.filter(user=user).values_list('layer_id', flat=True)}
    nodes = list(nodes)
    for node in nodes:
        target = portal_target(node.get('quantum'))
        if target is not None and target not in existing:
            node['quantum'] = '[]'
    return nodes


@login_required
def delete_layer(request):
    if request.method == 'POST':
        user = request.user
        try:
            json_data = json.loads(request.body)
            logger.debug(f'Received JSON data: {json_data}')  # Log the JSON data    
        except json.JSONDecodeError:
            return JsonResponse({'error': 'Invalid JSON data'}, status=400)
        # Save data to the database
        for group_data in json_data:
            layer_id = group_data.get('layerid') 
            if layer_id:
                layer_instance = Layer.objects.get(user=user, layer_id=layer_id) 
                # CHECK FOR FILES TO REMOVE
                user_folder = str(user.id)  # Folder based on user ID
                layer_folder = str(layer_id)  # Folder based on the layer number                
                # Construct the full path to the folder to delete
                folder_path = os.path.join(settings.BASE_DIR, 'nodzapp','media', 'uploads', user_folder, layer_folder)
                # Check if the folder exists
                if os.path.exists(folder_path):
                    # Delete the folder and all its contents (subdirectories and files)
                    shutil.rmtree(folder_path)  
                    print("Folder deleted successfully.")
                else:
                    print("Folder does not exist.")

                # Portails qui menaient à cette dimension : ils redeviennent des nodes simples (un portail stocke
                # [{"node": "N-x", "layer": "n"}] ; l'ancien nettoyage cherchait une clé "id" qui n'existe pas).
                for tunnel in Node.objects.filter(user=user, quantum__contains='"layer"').exclude(layer=layer_instance):
                    if portal_target(tunnel.quantum) == str(layer_id):
                        tunnel.quantum = json.dumps([])
                        tunnel.save(update_fields=['quantum'])

                deleted, _ = Layer.objects.filter(user=user, layer_id=layer_id).delete()                
                Param.objects.filter(user=user, layer=layer_id).update(layer=1)  # la dernière dimension ouverte n'existe plus : Home
        return JsonResponse({'message': 'Layer successfully deleted.'})
    else:
        return JsonResponse({'error': 'Invalid request method.'}, status=400)

############################## NODES GESTION ##############################

@login_required
def save_node(request):
    if request.method == 'POST':
        user = request.user
        try:
            json_data = json.loads(request.body)
            logger.debug(f'Received JSON data: {json_data}')  # Log the JSON data
    
        except json.JSONDecodeError:
            return JsonResponse({'error': 'Invalid JSON data'}, status=400)

        # Save data to the database
        for group_data in json_data:
          
            if 'id' in group_data:
                # print(user_id,group_data['id']),
                layer_instance, _ = Layer.objects.get_or_create(user=user, layer_id=group_data.get('layer', 1))
                node, created = Node.objects.get_or_create(
                    user=user, 
                    node_id=group_data['id'],
                    defaults={'layer': layer_instance}  # Ensure a default layer is provided
                )
                node = Node.objects.filter(user=user, node_id=group_data['id'])
                
                # Le fichier et son aperçu ne sont écrits que par l'envoi (upload_file) : les réécrire ici, d'après une
                # lecture faite avant, effaçait un fichier envoyé pendant la sauvegarde (dépôt sur la toile).
                # Node collé : il partage le fichier de son original, nommé par `file` (« N-<id> ») ; les fichiers ne
                # sont jamais effacés du stockage, l'original peut disparaître sans lui.
                shared = {}
                source = re.fullmatch(r'N-(\d+)', str(group_data.get('file') or ''))
                if source and int(source.group(1)) != int(group_data['id']) and not node.filter(file__gt='').exists():
                    shared['file'] = Node.objects.filter(user=user, node_id=int(source.group(1))).values_list('file', flat=True).first() or None

                # Fetch layer by user and layer_id
                try:
                    layer_instance = Layer.objects.get(user=user, layer_id=group_data['layer'])
                except Layer.DoesNotExist:
                    return JsonResponse({'error': f'Layer {group_data["layer"]} does not exist for this user'}, status=400)

                node.update(
                    x_coordinate=group_data['x'],
                    y_coordinate=group_data['y'],
                    type=group_data['type'],
                    color=group_data['color'],
                    shape=group_data['shape'],
                    likes=group_data['likes'],
                    radius=group_data['radius'],
                    ratio=float(group_data.get('ratio') or 0),
                    layer=layer_instance,
                    text_content=group_data['textContent'],
                    image_content=group_data['imgContent'],
                    canvas_content=group_data['canvasContent'],                 
                    file_name=group_data['fileName'],
                    links=group_data['links'],
                    siblings=group_data['siblings'],
                    quantum=group_data['quantum'],
                    notification=group_data['notification'],
                    lock=group_data['lock'],
                    modified_at=timezone.localtime(timezone.now()),
                    archive = False,
                    **shared,
                )

            elif 'linkid' in group_data:
                try:
                    layer_instance = Layer.objects.get(user=user, layer_id=group_data['layer'])
                except Layer.DoesNotExist:
                    return JsonResponse({'error': f'Layer {group_data["layer"]} does not exist for this user'}, status=400)

                print(group_data)
                link, created = Link.objects.get_or_create(user=user,link_id=group_data['linkid'],defaults={'layer': layer_instance})
                link = Link.objects.filter(user=user,link_id=group_data['linkid'])
                link.update(
                    linkA=group_data['linkA'],
                    linkB=group_data['linkB'],
                    layer=layer_instance,
                    user=user,
                    archive = False,
                )
            else:

                nodecounter = Node.objects.filter(user=user).aggregate(Max('node_id'))['node_id__max'] or 1
                linkcounter = Link.objects.filter(user=user).aggregate(Max('link_id'))['link_id__max'] or 1
                layercounter = Layer.objects.filter(user=user).aggregate(Max('layer_id'))['layer_id__max'] or 1

                user.nodescounter = Node.objects.filter(user=user,archive=False).count()
                user.save()
               
                Param.objects.get_or_create(user=user)
                param = Param.objects.filter(user=user)
                param.update(
                    originX=group_data['originX'],
                    originY=group_data['originY'],
                    originLayer=group_data.get('originLayer'),
                    nodecounter=nodecounter,
                    linkcounter=linkcounter,
                    layercounter=layercounter,
                    dark=group_data['dark'],
                    sound=group_data['sound'],
                    fullscreen=group_data['fullscreen'],
                    layer=group_data['layer'],
                )


        return JsonResponse({'message': 'Node element saved successfully.'})
    else:
        return JsonResponse({'error': 'Invalid request method.'}, status=400)
    
@login_required
def save_template(request):
    if request.method == 'POST':
        user = request.user
        try:
            json_data = json.loads(request.body)
            logger.debug(f'Received JSON data: {json_data}')     
        except json.JSONDecodeError:
            return JsonResponse({'error': 'Invalid JSON data'}, status=400)

        # Save data to the database
        for group_data in json_data:          
            if 'id' in group_data:
                layer_instance, _ = Layer.objects.get_or_create(user=user, layer_id=group_data.get('layer', 1))
                Template.objects.get_or_create(user=user, template_id=group_data['id'],defaults={'layer': layer_instance})
                Template.objects.filter(user=user, template_id=group_data['id']).update(
                    x_coordinate=group_data['x'],
                    y_coordinate=group_data['y'],
                    type=group_data['type'],
                    lock=group_data['lock'],
                    size=group_data['size'],
                    layer=layer_instance,
                    archive=False,
                )
        return JsonResponse({'message': 'Template element saved successfully.'})
    else:
        return JsonResponse({'error': 'Invalid request method.'}, status=400)
    
    
@login_required
def save_quantum(request):
    if request.method == 'POST':
        user = request.user
        try:
            json_data = json.loads(request.body)
            logger.debug(f'Received JSON data: {json_data}')  # Log the JSON data
    
        except json.JSONDecodeError:
            return JsonResponse({'error': 'Invalid JSON data'}, status=400)

        # Save data to the database
        for group_data in json_data:          
            if 'node' in group_data:
                node = Node.objects.filter(user=user, node_id=group_data['node']).first()
                print(node.quantum)
                if node:
                    quantum_str = node.quantum  # Get the JSON string from the database
                    try:
                        quantum_data = json.loads(quantum_str) if quantum_str else []
                    except json.JSONDecodeError:
                        quantum_data = []
      
                    # Ensure quantum_data is a list
                    if not isinstance(quantum_data, list):
                        quantum_data = []

                    # If quantum_data exists, update it; otherwise, create new entry
                    if quantum_data:
                        for item in quantum_data:
                            if isinstance(item, dict):  # Ensure item is a dictionary
                                item["layer"] = str(group_data['layer'])
                                item["node"] = "N-" + str(group_data['tunnelid'])
                    else:
                        quantum_data.append({
                            "node": "N-" + str(group_data['tunnelid']),
                            "layer": str(group_data['layer'])
                        })

                    # Save the updated JSON back to the database
                    node.quantum = json.dumps(quantum_data)  
                    node.save()

                    print("Updated quantum:", node.quantum)  # Debugging print
                    data = {
                    'update': {
                        'nodeid': node.node_id,
                        'quantum': node.quantum,
                    }}

                    return JsonResponse(data)
    else:
        return JsonResponse({'error': 'Invalid request method.'}, status=400)
    
@login_required
def delete_quantum(request):
    if request.method == 'POST':
        user = request.user
        try:
            json_data = json.loads(request.body)
            logger.debug(f'Received JSON data: {json_data}')  # Log the JSON data
    
        except json.JSONDecodeError:
            return JsonResponse({'error': 'Invalid JSON data'}, status=400)

        # Save data to the database
        for group_data in json_data:          
            if 'id' in group_data:
                node = Node.objects.filter(user=user, node_id=group_data['id']).first()    
                if node:
                    # Reset quantum to an empty JSON array
                    node.quantum = json.dumps([])  
                    node.save()
                    return HttpResponse('Quantum deleted')
    else:
        return JsonResponse({'error': 'Invalid request method.'}, status=400)
    
@login_required
def delete (request):
    if request.method == 'POST':
        user = request.user
        try:
            json_data = json.loads(request.body)
            print(json_data)
            logger.debug(f'Received JSON data: {json_data}')  # Log the JSON data
    
        except json.JSONDecodeError:
            return JsonResponse({'error': 'Invalid JSON data'}, status=400)

        # Save data to the database
        for group_data in json_data:
            
            if 'id' in group_data:
                node = Node.objects.filter(user=user, node_id=group_data['id'])
                node.update(
                    archive=True,
                )
            elif 'linkid' in group_data:
                link = Link.objects.filter(user=user, link_id=group_data['linkid'])
                link.update(
                    archive=True,
                )
            elif 'templateid' in group_data:
                template = Template.objects.filter(user=user, template_id=group_data['templateid'])
                template.update(
                    archive=True,
                )
        return JsonResponse({'message': 'Node elements deleted successfully.'})
    else:
        return JsonResponse({'error': 'Invalid request method.'}, status=400)

@login_required
def loading(request):
    if request.method == 'POST':
        user = request.user
        try:
            json_data = json.loads(request.body)
            logger.debug(f'Received JSON data: {json_data['layer']}')  
            if json_data['layer'] == 0: #Login
                layer = Param.objects.filter(user=user).values('layer').first()['layer']          
                if not Layer.objects.filter(user=user, layer_id=layer).exists():  # dimension supprimée entre-temps : Home
                    layer = 1
            elif json_data['layer'] == -1: #Register
                Param.objects.create(user=user)
                params = Param.objects.filter(user=user).values('originX', 'originY', 'originLayer', 'layer', 'dark', 'sound', 'nodecounter', 'linkcounter','layercounter')
                formatted_params = []
                for param_name in ['originX', 'originY', 'originLayer', 'layer', 'dark', 'sound', 'nodecounter', 'linkcounter', 'layercounter']:
                    if param_name in params[0]:  # Assuming there's at least one result
                        formatted_params.append({'name': param_name, 'value': params[0][param_name]})
                layer = Layer.objects.get(user=user)  
                data = {
                    'layers': {
                        'layerid': layer.layer_id,
                        'layername': layer.layer_name,
                    },
                    'params': formatted_params}
                return JsonResponse(data)
            else:
                layer = json_data['layer']
    
        except json.JSONDecodeError:
            return JsonResponse({'error': 'Invalid JSON data'}, status=400)
      
        # Case login        
        formatted_profile = []
        formatted_profile.append({'name':'id', 'value': user.id})
        formatted_profile.append({'name':'admin', 'value': user.is_staff})
        formatted_profile.append({'name':'username', 'value': user.username})
        formatted_date = user.date_joined.strftime('%Y-%m-%d %H:%M:%S') if user.date_joined else None
        formatted_profile.append({'name': 'date_joined', 'value': formatted_date})
        formatted_profile.append({'name':'email', 'value': user.email})
        formatted_profile.append({'name':'country', 'value': user.country})
        # age = datetime.now().date() - user.birthdate
        # formatted_profile.append({'name':'age', 'value': age.days // 365})
        formatted_profile.append({'name':'nodes', 'value': Node.objects.filter(user=user).count()})
        formatted_profile.append({'name':'text_nodes', 'value': Node.objects.filter(user=user,type='text',archive=False).count()})
        formatted_profile.append({'name':'image_nodes', 'value': Node.objects.filter(user=user,type='image',archive=False).count()})
        formatted_profile.append({'name':'file_nodes', 'value': Node.objects.filter(user=user,type='file',archive=False).count()})
        formatted_profile.append({'name':'sketch_nodes', 'value': Node.objects.filter(user=user,type='canvas',archive=False).count()})

        layer_instance = Layer.objects.filter(user=user, layer_id=layer).first()
        if layer_instance is None:  # dimension supprimée (portail ou onglet resté ouvert)
            return JsonResponse({'error': 'missing layer'}, status=404)
        # Retrieve all groups and link data from the database
        nodes = without_dead_portals(Node.objects.filter(user=user,archive=False, layer=layer_instance).values('node_id', 'x_coordinate', 'y_coordinate', 'layer__layer_id',
                                          'type', 'color','shape','likes', 'radius', 'ratio', 'rank', 'quantum',
                                          'text_content','image_content','canvas_content',
                                          'file','file_name', 'notification', 'lock'), user)
        links = Link.objects.filter(user=user,archive=False,layer=layer_instance).values('link_id', 'linkA', 'linkB')
        templates = Template.objects.filter(user=user,archive=False,layer=layer_instance).values('template_id', 'x_coordinate', 'y_coordinate','type','lock','size')
        params = Param.objects.filter(user=user).values('originX', 'originY', 'originLayer', 'layer', 'dark', 'sound', 'nodecounter', 'linkcounter','layercounter')
        formatted_params = []

        for param_name in ['originX', 'originY', 'originLayer', 'layer', 'dark', 'sound', 'fullscreen', 'nodecounter', 'linkcounter', 'layercounter']:
            if param_name in params[0]:  # Assuming there's at least one result
                formatted_params.append({'name': param_name, 'value': params[0][param_name]})
        
        layers = Layer.objects.filter(user=request.user)    

        #Notifications
        # Compute the limit date
        one_week_from_now = datetime.now() + timedelta(weeks=1) 
        notifications = []
        for item in Node.objects.filter(user=user, archive=False).exclude(Q(notification='') | Q(notification__isnull=True)).values('notification', 'layer', 'node_id'):
            try:
                notification_date = parse_notification_date(item['notification'])
                if notification_date <= one_week_from_now:
                    notifications.append(item)
            except ValueError:
                # Handle any parsing errors if the format is invalid
                pass
 
        # Serialize the data into JSON format. Layer = 0 for login else just loading a layer
        if json_data['layer'] == 0:     
            data = {
                'layers': [
                    {
                        'layerid': layer.layer_id,
                        'layername': layer.layer_name,
                    }
                    for layer in layers
                ],
                'params': formatted_params,
                'nodes': list(nodes),
                'links': list(links), 
                'templates': list(templates), 
                'user': formatted_profile, 
                'notifications': list(notifications),         
            }
        else:
            data = {
                'nodes': list(nodes),
                'links': list(links),
                'templates': list(templates),   
            }
    
        # Return the JSON data as an HTTP response
        return JsonResponse(data)
    else:
        # Handle unsupported HTTP methods
        return JsonResponse({'error': 'Method not allowed'}, status=405)


from datetime import datetime, timedelta
from django.db.models import Q

def parse_notification_date(notification_text):
    """Parse text date format DD-MM-YYYY HH:MM to a datetime object."""
    return datetime.strptime(notification_text, "%d-%m-%Y %H:%M")

############################## PROFILE GET/SAVE ##############################

def get_profile(request):
    if request.method == 'POST':
        user = request.user
        formatted_profile = []
        formatted_profile.append({'name':'id', 'value': user.id})
        formatted_profile.append({'name':'username', 'value': user.username})
        formatted_date = user.date_joined.strftime('%Y-%m-%d %H:%M:%S') if user.date_joined else None
        formatted_profile.append({'name': 'date_joined', 'value': formatted_date})
        formatted_profile.append({'name':'email', 'value': user.email})
        formatted_profile.append({'name':'country', 'value': user.country})
        age = datetime.now().date() - user.birthdate
        formatted_profile.append({'name':'age', 'value': age.days // 365})
        formatted_profile.append({'name':'nodes', 'value': Node.objects.filter(user=user).count()})
        formatted_profile.append({'name':'text_nodes', 'value': Node.objects.filter(user=user,type='text',archive=False).count()})
        formatted_profile.append({'name':'image_nodes', 'value': Node.objects.filter(user=user,type='image',archive=False).count()})
        formatted_profile.append({'name':'file_nodes', 'value': Node.objects.filter(user=user,type='file',archive=False).count()})
        formatted_profile.append({'name':'sketch_nodes', 'value': Node.objects.filter(user=user,type='canvas',archive=False).count()})
        formatted_profile.append({'name':'code_nodes', 'value': Node.objects.filter(user=user,type='code',archive=False).count()})
        formatted_profile.append({'name':'referrals', 'value': user.referree_points})
        formatted_profile.append({'name':'language', 'value': user.language})
        data = {
            'profile': formatted_profile,   
        }
    
        # Return the JSON data as an HTTP response
        return JsonResponse(data)


def save_profile(request):
    if request.method == 'POST':
        user = request.user
        try:
            json_data = json.loads(request.body)
            logger.debug(f'Received JSON data: {json_data}')  # Log the JSON data
           
            if 'username' in json_data:
                user.username = json_data['username']
            elif 'email' in json_data:
                user.email = json_data['email']
            elif 'country' in json_data:
                user.country = json_data['country']
            elif 'language' in json_data:
                user.language = json_data['language'] if json_data['language'] in ('fr', 'en') else ''
            user.save()

            return JsonResponse({'success': 'Saved to database'})
        except json.JSONDecodeError:
            return JsonResponse({'error': 'Invalid JSON data'}, status=400)

        

############################## SEMANTIC SEARCH ##############################
    
def semantic_search(request):
    if request.method == 'POST':
        user = request.user
        try:
            json_data = json.loads(request.body)
            logger.debug(f'Received JSON data: {json_data}')  # Log the JSON data
    
        except json.JSONDecodeError:
            return JsonResponse({'error': 'Invalid JSON data'}, status=400)

        search = json_data[0]['search']
 
        nodes = Node.objects.filter(user=user,archive=False).values('node_id','layer__layer_id','text_content','image_content','file_name','file_text_content','created_at','modified_at')
        ranked_nodes = []
        for node in nodes:
            # Calculate matching score based on criteria
            matching_score = calculate_matching_score(node, search)

            # Append node with matching score to ranked_nodes list
            ranked_nodes.append({
                'id': node.get('node_id'),
                'layer': node.get('layer__layer_id'),
                'matching_score': matching_score
            })

        # Sort ranked nodes based on matching score (descending order)
        ranked_nodes.sort(key=lambda x: x['matching_score'], reverse=True)
  
        # Serialize ranked nodes to JSON and return as response
        return JsonResponse({'ranked_nodes': ranked_nodes})

    else:
        return JsonResponse({'error': 'Invalid request method.'}, status=400)
    


def calculate_matching_score(node, criteria):
    # Convert strings to lowercase for case-insensitive comparison + Decode HTML entities
    criteria = html.unescape(criteria.lower())
    # Extract text content and ensure it is not None before lowercasing
    textcontent = html.unescape(node.get('text_content', '').lower()) if node.get('text_content') is not None else ''
    filename = node.get('file_name', '').lower() if node.get('file_name') is not None else ''
    filetextcontent = node.get('file_text_content', '').lower() if node.get('file_text_content') is not None else ''
    imagecontent = node.get('image_content', '').lower() if node.get('image_content') is not None else ''

    # Extract created_at and modified_at, handle None values
    created = node.get('created_at')
    modified = node.get('modified_at')
    
    # Tokenize strings into sets of words for faster lookup
    criteria_words = set(criteria.split())
    node_words = set(textcontent.split())
    filename_words = set(filename.split())
    file_words = set(filetextcontent.split())
    image_words = set(imagecontent.split())
    # Initialize an empty set for search_list
    search_list = set()

    # Add node_words, imagecontent, filename, and file_words to search_list
    search_list.update(node_words)
    search_list.update(filename_words)
    search_list.update(image_words)
  
    # print('criteria_words',criteria_words)
    # print('node_words',node_words)
    # print('file_words',file_words)
    # print('filename',filename)
    # Find matches between criteria words and words in node content
    matches = set()
    # Initialize score counter
    score = 0
    for word in search_list:
        if any(criterion in word for criterion in criteria_words):
            matches.add(word)
            score += 10
            print(node,word)
    
    search_list = set()
    search_list.update(file_words)

    for word in search_list:
        if any(criterion in word for criterion in criteria_words):
            matches.add(word)
            score += 1
    # Print or return matches based on your requirement
    # print(matches)
    return score

    # # Calculate number of perfect complete word matches
    # perfect_matches = sum(1 for word in criteria_words if word in node_words)

    # # Calculate matching score based on perfect matches and criteria length
    # if len(criteria_words) > 0:
    #     matching_score = perfect_matches / len(criteria_words)
    # else:
    #     matching_score = 0

    # return matching_score


############################## FILE HANDLING ##############################

from django.conf import settings
import mimetypes
import os
import threading

from django.db import connection

from graph.extract import extract_text


def file_response(node):
    """Le fichier d'origine du node. Son aperçu (PDF, Word, Excel, PowerPoint) est dessiné par le navigateur
    (gardien/documents.js) : plus de conversion côté serveur."""
    content_type = mimetypes.guess_type(node.file_name or '')[0] or 'application/octet-stream'
    return FileResponse(node.file.open('rb'), content_type=content_type)


def index_file_text(pk):
    """Texte du document pour la recherche, lu à part : un gros PDF ne retarde pas l'envoi."""
    try:
        node = Node.objects.filter(pk=pk).only('file').first()
        if node and node.file:
            Node.objects.filter(pk=pk).update(file_text_content=extract_text(node.file.path))
    finally:
        connection.close()

############################## UPLOAD

def upload_file(request):
    if request.method == 'POST' and request.FILES.get('file'):
        user = request.user
        layer_instance, _ = Layer.objects.get_or_create(user=user, layer_id=request.POST.get('layer'))
        node, _ = Node.objects.get_or_create(user=user, node_id=request.POST.get('nodeID'), defaults={'layer': layer_instance})
        node.file = request.FILES['file']
        node.file_name = request.POST.get('fileName')
        node.type = 'file'
        node.save()
        threading.Thread(target=index_file_text, args=(node.pk,), daemon=True).start()
        return file_response(node)
    return HttpResponse("No file uploaded.")

############################## LOAD FILE

def load_file(request):
    if request.method == 'POST':
        data = json.loads(request.body)
        node = Node.objects.filter(user=request.user, node_id=data.get('nodeID'), file_name=data.get('fileName')).first()
        if node is None or not node.file:
            return HttpResponse("File not found", status=404)
        try:
            return file_response(node)
        except FileNotFoundError:
            return HttpResponse("File not found", status=404)
    return HttpResponse("Network error.")

############################## DOWNLOAD

from django.http import FileResponse

def download_file(request):
    if request.method == 'POST':
        try:
            # Parse the JSON data from the request body
            data = json.loads(request.body)
            tag_name = data.get('tagName') 
            id = data.get('id')  
            userID = request.user.id
            print({'tagName': tag_name, 'id':id, 'userid':userID})

        except json.JSONDecodeError:
            return JsonResponse({'error': 'Invalid JSON data'}, status=400)
          
        # Retrieve the file object
        uploaded_file = Node.objects.filter(file_name=tag_name,node_id=id,user_id=userID)[0]
       
        if uploaded_file:
            # Get the file path from the UploadedFile object
            file_path = uploaded_file.file.path
            # Open the file in binary mode
            file = open(file_path, 'rb')
            # Return the file as an HTTP response
            response = FileResponse(file)
            return response
        
        else:
            # Handle case where file does not exist
            return JsonResponse({'error': 'File not found'}, status=404)
    else:
        # Handle unsupported HTTP methods
        return JsonResponse({'error': 'Method not allowed'}, status=405)


############################## VIEWS DISPATCHER ##############################

def privacy(request): 
    return render(request, "privacy.html")

def terms(request): 
    return render(request, "terms.html")

def contact(request): 
    return render(request, "contact.html")

def universe(request):   
    r_id = request.GET.get('r')
    # Plus de logout ici : un autre onglet, un rechargement ou un préchargement de /universe
    # déconnectait la page ouverte. Une session déjà ouverte (compte ou invité) est signalée à la page,
    # qui la reprend sans LOGIN / GUEST seulement après un changement de langue (interface.js) ; la
    # déconnexion se fait par le profil.
    user = request.user
    context = {'r': r_id, 'resume': user.is_authenticated,
               'guest': user.is_authenticated and bool(re.match(r'^guest\d+@nodz\.com$', user.email or '')),
               'visitor': user.is_authenticated and hasattr(user, 'visitor'),  # entré sans compte par un salon (toolbox/visitors.py)
               'language': user.language if user.is_authenticated else ''}
    return render(request, "universe.html", context)

def referree(request, r_id):
    if settings.NODZ_PRIVATE:
        return closed()
    try:
        referrer = NodzUser.objects.get(id=r_id)        
        # Redirect the user to /you/ with the r_id as a query parameter
        return redirect(f"{reverse('universe')}?r={r_id}")
    except NodzUser.DoesNotExist:
        return HttpResponse('Referrer not found.', status=404)

from datetime import date
GUEST = re.compile(r'^guest\d+@nodz\.com$')  # comptes invités (sans vraie adresse)


def referrer(request):
    """Le filleul vient de créer son compte avec le lien d'un parrain (/universe/r-<id>/) : un seul parrain par compte,
    pas soi-même, pas un compte invité, et seulement dans le jour de l'inscription. Le parrain gagne un point."""
    if settings.NODZ_PRIVATE:
        return closed()
    if request.method != 'POST' or not request.user.is_authenticated:
        return JsonResponse({'error': 'Invalid request'}, status=400)
    try:
        json_data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Invalid JSON data'}, status=400)
    referrer_id = next((str(g.get('referrer')) for g in json_data if isinstance(g, dict) and 'referrer' in g), '') if isinstance(json_data, list) else ''
    if not referrer_id.isdigit():
        return JsonResponse({'error': 'Invalid referrer ID'}, status=400)
    referree = request.user
    if (referree.referrer or int(referrer_id) == referree.id or GUEST.match(referree.email or '')
            or not referree.date_joined or timezone.now() - referree.date_joined > timedelta(days=1)):
        return JsonResponse({'error': 'Parrainage refusé'}, status=400)
    referrer = get_object_or_404(NodzUser, id=int(referrer_id))
    try:
        sponsored = json.loads(referrer.referrees) if referrer.referrees else []
    except json.JSONDecodeError:
        sponsored = []
    sponsored = sponsored if isinstance(sponsored, list) else []
    sponsored.append({str(date.today()): str(referree.id)})
    referree.referrer = referrer.id
    referree.save(update_fields=['referrer'])
    referrer.referree_points += 1
    referrer.referrees = json.dumps(sponsored)
    referrer.save(update_fields=['referree_points', 'referrees'])
    return JsonResponse({'message': 'Referrer updated successfully!'})
     


def test(request): 
    return render(request, "test.html")




############################## CONTACT ##############################


from django.core.mail import send_mail
from django.shortcuts import render
from django.conf import settings
from .forms import ContactForm
from django.contrib import messages

def feedback(request):
    if request.method == 'POST':
        form = ContactForm(request.POST)
        if form.is_valid():
            # Get form data
            name = form.cleaned_data['name']
            email = form.cleaned_data['email']
            message = form.cleaned_data['message']

            # Gardé dans l'admin Django (Contact messages), puis signalé par e-mail à CONTACT_EMAIL
            ContactMessage.objects.create(name=name, email=email, message=message)
            try:
                send_mail(
                    f"New Contact Form Message from {name}",
                    f"Name: {name}\nEmail: {email}\nMessage: {message}",
                    settings.DEFAULT_FROM_EMAIL,
                    [settings.CONTACT_EMAIL],
                    fail_silently=False,
                )
            except Exception:  # un serveur de courrier en panne : le message reste dans l'admin
                logger.exception('e-mail du formulaire de contact')
            messages.success(request, "Your message has been sent successfully!")
            return redirect('contact')
        else:
            messages.error(request, "There was an error with your form.")
    else:
        form = ContactForm()

    return render(request, 'contact.html', {'form': form})


############################## SECURE FILE DOWNLOAD OUTSIDE Nod-Z ##############################
from itsdangerous import URLSafeTimedSerializer
from django.shortcuts import get_object_or_404
from django.http import FileResponse, Http404
SECRET_KEY = settings.SECRET_KEY  # Use Django's secret key
serializer = URLSafeTimedSerializer(SECRET_KEY)
from django.contrib.sites.shortcuts import get_current_site

@login_required
def generate_download_link(request,node_id, filename):
    """Generate a secure, encrypted download link"""
    data = {"user_id": request.user.id, "node_id": node_id}  
    token = serializer.dumps(data)  # Encrypt sensitive data
    current_site = get_current_site(request)  # Get the current domain (e.g., 127.0.0.1:8000)
    site_url = f"http://{current_site.domain}"
    secure_link = f"{site_url}/get-file/{token}/{filename}"
    logger.info(f"Generated download link: {secure_link}")
    return JsonResponse({"download_url": secure_link})

def get_file(request, token, filename):
    """Decrypt token & serve the file if valid"""
    try:
        data = serializer.loads(token)
        user_id = data["user_id"]
        node_id = data["node_id"]

        # Construct the file path (assuming a structure based on user & node)
        uploaded_file = Node.objects.filter(file_name=filename,node_id=node_id,user_id=user_id)[0]
        file_path = uploaded_file.file.path

        if os.path.exists(file_path):
            return FileResponse(open(file_path, 'rb'), as_attachment=True)
        else:
            raise Http404("File not found")
    except Exception:
        raise Http404("Invalid or expired link")


############################## VERIFY EMAIL ##############################

# Global dictionary to store validation codes temporarily (in memory)
validation_codes = {}

# View to send the validation code to the user's email
def send_validation_code(request):
    if request.method == 'POST':
        email = request.POST.get('email')
        
        if not email:
            return JsonResponse({'error': 'Email is required'}, status=400)

        # Generate a random 6-digit validation code
        validation_code = str(random.randint(100000, 999999))

        # Store it temporarily in memory (use a database for production)
        validation_codes[email] = validation_code

        # Send email to the user with the validation code
        from toolbox import i18n
        send_mail(
            i18n.say(request.user, 'Ton code de validation Nodz', 'Your Nodz validation code'),
            i18n.say(request.user, 'Ton code de validation est : {code}', 'Your validation code is: {code}', code=validation_code),
            'no-reply@yourdomain.com',
            [email],
            fail_silently=False,
        )

        return JsonResponse({'status': 'Validation code sent'})
    return JsonResponse({'error': 'Invalid request method'}, status=405)

# View to verify the code entered by the user
def verify_validation_code(request):
    if request.method == 'POST':
        email = request.POST.get('email')
        code = request.POST.get('code')

        if not email or not code:
            return JsonResponse({'error': 'Email and code are required'}, status=400)

        # Check if the code matches the one we stored
        if validation_codes.get(email) == code:
            if NodzUser.objects.filter(email=email).exists():
                return JsonResponse({'error': 'This email is already used'},status=400)
            return JsonResponse({'status': 'Code is correct!'})
        else:
            return JsonResponse({'error': 'Invalid code'}, status=400)

    return JsonResponse({'error': 'Invalid request method'}, status=405)

############################## SUBMIT FEEDBACK ##############################

@login_required
def submit_feedback(request):
    if request.method == "POST":
        data = json.loads(request.body)
        message_content = data[0].get('message')
        if message_content:
            # Create and save the feedback message
            feedback = Feedback.objects.create(
                user=request.user if request.user.is_authenticated else None,  # Associate with logged-in user if available
                message=message_content
            )
            return JsonResponse({'status': 'success', 'message': 'Feedback submitted successfully.'})
        else:
            return JsonResponse({'status': 'error', 'message': 'Message content is required.'}, status=400)
    return JsonResponse({'status': 'error', 'message': 'Invalid request.'}, status=400)


############################## ADMIN ##############################

@login_required  # Ensures user is logged in before accessing
def admin_users(request):
    if request.method == "POST":
        user = request.user
        if user.is_staff: 
            users = NodzUser.objects.all().values(
                'id', 'username', 'country', 'email', 'date_joined', 'premium', 'nodescounter', 'referree_points'
            )
            formatted_users = []
            for user in users:
                user['date_joined'] = user['date_joined'].strftime('%Y-%m-%d')  # Trim to YYYY-MM-DD
                formatted_users.append(user)
            data = {
                'users': list(formatted_users),  
            }    
            return JsonResponse(data)
        else:
            return JsonResponse({'status': 'error', 'message': 'Admin access required.'}, status=403)

    return JsonResponse({'status': 'error', 'message': 'Invalid request method. Use POST.'}, status=405)



@login_required
def admin_loading(request):
    if request.method == 'POST':
        if not request.user.is_staff:
            return JsonResponse({'error': 'User not allowed'}, status=405)
        try:
            json_data = json.loads(request.body)        
            userID = json_data['userID']
            user = NodzUser.objects.get(id=userID) 
            layer = json_data['layer']
    
        except json.JSONDecodeError:
            return JsonResponse({'error': 'Invalid JSON data'}, status=400)
            
        formatted_profile = []
        formatted_profile.append({'name':'id', 'value': user.id})
        formatted_profile.append({'name':'admin', 'value': user.is_staff})
        formatted_profile.append({'name':'username', 'value': user.username})
        formatted_date = user.date_joined.strftime('%Y-%m-%d %H:%M:%S') if user.date_joined else None
        formatted_profile.append({'name': 'date_joined', 'value': formatted_date})
        formatted_profile.append({'name':'email', 'value': user.email})
        formatted_profile.append({'name':'country', 'value': user.country})
        formatted_profile.append({'name':'nodes', 'value': Node.objects.filter(user=user).count()})
        formatted_profile.append({'name':'text_nodes', 'value': Node.objects.filter(user=user,type='text',archive=False).count()})
        formatted_profile.append({'name':'image_nodes', 'value': Node.objects.filter(user=user,type='image',archive=False).count()})
        formatted_profile.append({'name':'file_nodes', 'value': Node.objects.filter(user=user,type='file',archive=False).count()})
        formatted_profile.append({'name':'sketch_nodes', 'value': Node.objects.filter(user=user,type='canvas',archive=False).count()})

        layer_instance = Layer.objects.filter(user=user, layer_id=layer).first()
        if layer_instance is None:  # dimension supprimée (portail ou onglet resté ouvert)
            return JsonResponse({'error': 'missing layer'}, status=404)
        # Retrieve all groups and link data from the database
        nodes = without_dead_portals(Node.objects.filter(user=user,archive=False, layer=layer_instance).values('node_id', 'x_coordinate', 'y_coordinate', 'layer__layer_id',
                                          'type', 'color','shape','likes', 'radius', 'ratio', 'rank', 'quantum',
                                          'text_content','image_content','canvas_content',
                                          'file','file_name', 'notification', 'lock'), user)
        links = Link.objects.filter(user=user,archive=False,layer=layer_instance).values('link_id', 'linkA', 'linkB')
        templates = Template.objects.filter(user=user,archive=False,layer=layer_instance).values('template_id', 'x_coordinate', 'y_coordinate','type','lock','size')
        params = Param.objects.filter(user=user).values('originX', 'originY', 'originLayer', 'layer', 'dark', 'sound', 'nodecounter', 'linkcounter','layercounter')
        formatted_params = []

        for param_name in ['originX', 'originY', 'originLayer', 'layer', 'dark', 'sound', 'fullscreen', 'nodecounter', 'linkcounter', 'layercounter']:
            if param_name in params[0]:  # Assuming there's at least one result
                formatted_params.append({'name': param_name, 'value': params[0][param_name]})
        
        layers = Layer.objects.filter(user=request.user)    

        #Notifications
        # Compute the limit date
        one_week_from_now = datetime.now() + timedelta(weeks=1) 
        notifications = []
        for item in Node.objects.filter(user=user, archive=False).exclude(Q(notification='') | Q(notification__isnull=True)).values('notification', 'layer', 'node_id'):
            try:
                notification_date = parse_notification_date(item['notification'])
                if notification_date <= one_week_from_now:
                    notifications.append(item)
            except ValueError:
                # Handle any parsing errors if the format is invalid
                pass
 
        # Serialize the data into JSON format. Layer = 0 for login else just loading a layer
        if json_data['layer'] == 0:     
            data = {
                'layers': [
                    {
                        'layerid': layer.layer_id,
                        'layername': layer.layer_name,
                    }
                    for layer in layers
                ],
                'params': formatted_params,
                'nodes': list(nodes),
                'links': list(links), 
                'templates': list(templates), 
                'user': formatted_profile, 
                'notifications': list(notifications),         
            }
        else:
            data = {
                'nodes': list(nodes),
                'links': list(links),
                'templates': list(templates),   
            }
    
        # Return the JSON data as an HTTP response
        return JsonResponse(data)
    else:
        # Handle unsupported HTTP methods
        return JsonResponse({'error': 'Method not allowed'}, status=405)

