let tunnel;
document.addEventListener('keydown', function(event) {
   
    if (event.key === 'Enter' && selectedNodes.length > 0 && !isTyping  && !overlay) {
        if (JSON.parse(selectedNodes[selectedNodes.length - 1].getAttribute('quantum')).length === 0) {    
            tunnel = true;
            copynodes(tunnel);
            showPortal(selectedNodes[selectedNodes.length - 1]); 
            // if(!dark){
            //     selectedNodes[selectedNodes.length - 1].children[3].children[0].children[0].classList.remove('raydark');
            //     selectedNodes[selectedNodes.length - 1].children[3].children[0].children[0].classList.add('raylight');
            // }            
            // Reload the universe   
            createNewLayer();
            pastenodes(tunnel);   
            selectedNodes.length = 0;
            selectedLinks.length = 0;  
            
            // Dispatch mouse event on svg to prevent unfortunate dragging of node 
            // event = new MouseEvent('mouseup');
            // svg.dispatchEvent(event);  
        }     
    }
});


const dropdownContent = document.getElementById('dropdown-content');
const createLayerButton = document.getElementById('create-layer-btn');
const plusIcon = document.createElement('span');
plusIcon.textContent = '➕';
plusIcon.setAttribute('class', 'icon');   
plusIcon.style.marginLeft = '20px'
plusIcon.style.fontSize = '20px';
createLayerButton.appendChild(plusIcon);
const dropdownButton = document.querySelector('.dropdown-button');

// Nom d'une nouvelle dimension : le texte du node qui y part (portail par Entrée, Changer de dimension), sinon
// « Dimension N ». La ligne s'ouvre ensuite en champ pour le changer (dimensions.js).
function newLayerName(id) {
    const node = quantum ? cancelList[cancelList.length - 1]?.[1]?.[0] : selectedNodes[selectedNodes.length - 1];
    const text = (node?.querySelector?.('.node-text-input')?.textContent || '').replace(/\s+/g, ' ').trim();
    return text ? text.slice(0, 40) : nodzT('dim.default', { n: id });
}

// Create a new layer
function createNewLayer() {
    rebootUniverse();
    currentNode = null;  // comme load() : le node de l'ancienne dimension ne doit plus être redimensionné au zoom (la sélection reste : le portail la colle)
    layerCounter += 1;
    const newLayer = {id: layerCounter, name: newLayerName(layerCounter)};
    layers.push(newLayer);
    selectedLayer = newLayer;
    dropdownContent.style.display = 'none'; 
    onLayerSelect(newLayer); 
    layerNumber = newLayer.id;
    saveLayers(); 
    if (quantum) {
        cancel();
        cancelList.length = 0;
        cancelIndex = 0;
        quantum = false;
    }
    document.dispatchEvent(new CustomEvent('nodz-layer-created', { detail: { layer: newLayer } }));  // à nommer
}

function onLayerSelect(layer,old) {
    if(layerNumber === layer.id){
        return;
    }
    layerNumber = layer.id;
    if (old){
      load(layer.id);
    } else {
      selectedLayer = layer;
      renderLayers();
      tunnel = true;
    }
    dropdownContent.style.display = 'none';
}

// Dimension neuve, juste avant la fenêtre qui la nomme (gardien/dimensions.js) : au passage d'un portail, les
// étincelles, puis le node emporté apparaît.
function layerNamed() {
    isTyping = false;
    if (tunnel === true){
        triggerSparkles();
    } 
}

// Toggle dropdown visibility
dropdownButton.addEventListener('click', () => {
    dropdownContent.style.display = dropdownContent.style.display === 'block' ? 'none' : 'block';
});

// Render layers in dropdown
function renderLayers() {
    dropdownContent.innerHTML = '';
    dropdownContent.appendChild(createLayerButton);
    const index = layers.findIndex(l => l.id === selectedLayer.id);
    if (index !== -1) {
        // Remove the selected layer from its current position
        const [selected] = layers.splice(index, 1);
        // Insert it in the first position
        layers.splice(0, 0, selected);
    }
    layers.forEach(layer => {
        const layerItem = document.createElement('div');
        layerItem.classList.add('dropdown-item');
        layerItem.textContent = layer.name;

        // If this is the selected layer, highlight it
        if (selectedLayer && layer.id === selectedLayer.id) {
            layerItem.style.backgroundColor = '#b89af2'; // Highlight color
        }
        // Renommer et supprimer : dans la ligne même (gardien/dimensions.js)
        layerItem.addEventListener('click', () => onLayerSelect(layer,'old'));
        dropdownContent.appendChild(layerItem);
    });
    dropdownButton.innerHTML = `${selectedLayer.name} <span>&#9662;</span>`;  
}

function saveLayers() {
    const data = [];
    layers.forEach(function(layer) {
      const layerid = layer.id;
      const layerName = layer.name;
      data.push({
          layerid: layerid,
          layername: layerName,
      });
    }); 
    data.push({
      layercounter: layerCounter,
      layer: layerNumber,
    });
    const csrfToken = getCookie('nodz_csrftoken');
    return fetch('/save-layers/', {  // attendu par un import qui ouvre des dimensions (gardien/bridge.js)
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-CSRFToken': csrfToken,
        },
        body: JSON.stringify(data),
    }).then(response => {
        if (!response.ok) {
            throw new Error('Network response was not ok');
        }
        return response.json();
    }).catch(error => {
        console.error('There was a problem with layers saving operation:', error);
    });
}

function deleteLayer(layer) {
    const data = [];   
    const layerid = layer.id;
    const layerName = layer.name;
    data.push({
        layerid: layerid,
        layername: layerName,
    });    
    const csrfToken = getCookie('nodz_csrftoken');
    fetch('/delete-layer/', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-CSRFToken': csrfToken,
        },
        body: JSON.stringify(data),
    }).then(response => {
        if (!response.ok) {
            throw new Error('Network response was not ok');
        } else {
            // Portails affichés qui menaient à cette dimension : le serveur les a fermés, la page aussi.
            document.querySelectorAll('[quantum]').forEach(node => {
                const door = JSON.parse(node.getAttribute('quantum') || '[]')[0];
                if (door && String(door.layer) === String(layer.id)) {
                    node.setAttribute('quantum', JSON.stringify([]));
                    node.children[3].style.display = 'none';
                }
            });
            layers = layers.filter(l => l.id !== layer.id);
            if (layer.id === layerNumber) {  // on était dedans : retour à Home (id 1, quel que soit son nom)
                selectedLayer = layers.find(l => l.id === 1);
                onLayerSelect(selectedLayer,'old');
            } else {
                renderLayers();
            }
        }
        return response.json();
    }).catch(error => {
        console.error('There was a problem with deleting layer operation:', error);
    });
}

// Event listeners
createLayerButton.addEventListener('click', createNewLayer);

document.addEventListener('click', (e) => {
    // Close dropdown if clicked outside of the dropdown or button
    if (dropdownContent.style.display === 'block' && !dropdownContent.contains(e.target) && !dropdownButton.contains(e.target) && !document.body.querySelector('.popup')) {
        dropdownContent.style.display = 'none';
        isTyping = false;
        if (quantum) {
            cancel();
        }
    }  
});

function triggerSparkles() {
    const numSparkles = 320; // Adjust the number of sparkles
    const centerX = window.innerWidth / 2;
    const centerY = window.innerHeight / 2;

    for (let i = 0; i < numSparkles; i++) {
      const angle = (Math.PI * 2 / numSparkles) * i;
      const sparkle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');

      // Randomize sparkle properties
      const distance = Math.random() * 2000 + window.innerWidth/2;  // Distance to travel
      const size = Math.random() * 5 + 1;  // Size of sparkle
      const x = centerX + distance * Math.cos(angle);
      const y = centerY + distance * Math.sin(angle);

      // Create sparkle
      sparkle.setAttribute('cx', centerX);
      sparkle.setAttribute('cy', centerY);
      sparkle.setAttribute('r', size);
      sparkle.setAttribute('class', 'sparkle');
      if (dark) {
        sparkle.style.fill = '#b89af2';
      } else {
        sparkle.style.fill = '#6848A6';
      }
      
      svg.appendChild(sparkle);

      // Animate sparkle
      sparkle.style.transformOrigin = `${centerX}px ${centerY}px`;
      sparkle.style.animationDelay = `${Math.random() * 0.5}s`;

      // Move it outward
      const move = sparkle.animate([
        { transform: `translate(0px, 0px) scale(0.1)`, opacity: 0 },
        { transform: `translate(${x - centerX}px, ${y - centerY}px) scale(1.2)`, opacity: 1 },
        { transform: `translate(${x - centerX}px, ${y - centerY}px) scale(0.1)`, opacity: 0 }
      ], {
        duration: 4000, // Duration of each sparkle animation
        easing: 'cubic-bezier(0.25, 0.1, 0.25, 1)', // Smooth acceleration and deceleration
        fill: 'forwards',
        iterations: 1,
      });

      move.onfinish = () => {
        if(svg.contains(sparkle)){
          svg.removeChild(sparkle); // Remove sparkle after animation  
        }  
        const event = new MouseEvent('mouseup', {
            view: window,
            bubbles: true,
            cancelable: true,
            clientX: 0,  
            clientY: 0
        });    
        // Dispatch the event to the element
        svg.dispatchEvent(event);      
      };
    }
    if (tunnel){
        if(document.querySelectorAll('.node-group')[0]){
            setTimeout(() => {
                document.querySelectorAll('.node-group')[0].style.visibility = 'visible';
            }, 700);
        }        
        tunnel = false;
    }
}

function keydownPortal(event) {
    if (!isTyping && (event.key === 'Delete' || event.key === 'Backspace')) {
        // L'écouteur survit au node survolé quand la dimension se recharge sous le pointeur : sans portail, il s'en va.
        const quantumData = currentNode?.isConnected ? JSON.parse(currentNode.getAttribute('quantum') || '[]') : [];
        if (!quantumData[0]) {
            document.removeEventListener('keydown', keydownPortal);
            return;
        }
        currentNode.children[3].style.display = 'none';
        const id = quantumData[0].node;
        deleteQuantum(id);
        deleteQuantum(currentNode.id);
        currentNode.setAttribute('quantum', JSON.stringify([]));
        document.removeEventListener('keydown', keydownPortal);
    }
}