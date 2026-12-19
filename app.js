import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const container = document.getElementById('scene-container');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 0, 26);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

// Luci base
scene.add(new THREE.AmbientLight(0xffffff, 0.75));
const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
dirLight.position.set(15, 20, 25);
scene.add(dirLight);

// Sfera wireframe di riferimento ("reticolo cristallino")
const shellGeo = new THREE.IcosahedronGeometry(9.2, 2);
const shellMat = new THREE.MeshBasicMaterial({
  color: 0x1e293b,
  wireframe: true,
  transparent: true,
  opacity: 0.25
});
scene.add(new THREE.Mesh(shellGeo, shellMat));

let data = { groups: [], people: [], edges: [] };
const groupById = new Map();
const personById = new Map();
const nodeMeshes = new Map();   // id -> Mesh
const nodeRings = new Map();    // id -> anello giallo
const edgeLines = [];           // { line, edge }

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

const searchInput = document.getElementById('search-input');
const searchResults = document.getElementById('search-results');
const toggleEx = document.getElementById('toggle-ex');
const toggleYellow = document.getElementById('toggle-yellow');
const btnReset = document.getElementById('btn-reset');
const drawer = document.getElementById('drawer');
const drawerContent = document.getElementById('drawer-content');
const drawerClose = document.getElementById('drawer-close');

// Caricamento dati
fetch('./data.json')
  .then(r => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  })
  .then(json => {
    data = json;
    if (data.meta?.defaults) {
      toggleEx.checked = Boolean(data.meta.defaults.showEx);
      toggleYellow.checked = data.meta.defaults.highlightYellow !== false;
    }
    buildGraph();
    applyFilters();
  })
  .catch(err => {
    console.error('Errore nel caricamento di data.json:', err);
  });

function getSpherePosition(index, total, radius = 9) {
  // Distribuzione uniforme su sfera (Fibonacci sphere)
  const y = 1 - (index / Math.max(total - 1, 1)) * 2;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const theta = goldenAngle * index;
  return new THREE.Vector3(Math.cos(theta) * r * radius, y * radius, Math.sin(theta) * r * radius);
}

function buildGraph() {
  data.groups.forEach(g => groupById.set(g.id, g));
  data.people.forEach(p => personById.set(p.id, p));

  const nodeGeo = new THREE.SphereGeometry(0.45, 24, 24);
  const ringGeo = new THREE.RingGeometry(0.6, 0.78, 32);

  data.people.forEach((p, idx) => {
    const pos = getSpherePosition(idx, data.people.length, 9);
    const primaryGroup = groupById.get(p.groupIds?.[0]);
    const color = primaryGroup?.color || '#38bdf8';

    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.3,
      metalness: 0.2,
      emissive: p.isYellow ? 0x664d00 : 0x000000
    });

    const mesh = new THREE.Mesh(nodeGeo, mat);
    mesh.position.copy(pos);
    mesh.userData = { personId: p.id };
    scene.add(mesh);
    nodeMeshes.set(p.id, mesh);

    // Anello per i nomi in giallo
    if (p.isYellow) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.copy(pos);
      scene.add(ring);
      nodeRings.set(p.id, ring);
    }
  });

  // Archi / collegamenti
  data.edges.forEach(edge => {
    const a = nodeMeshes.get(edge.from);
    const b = nodeMeshes.get(edge.to);
    if (!a || !b) return;

    const geo = new THREE.BufferGeometry().setFromPoints([a.position, b.position]);
    const mat = edge.isEx
      ? new THREE.LineDashedMaterial({ color: 0x64748b, dashSize: 0.35, gapSize: 0.25, transparent: true, opacity: 0.55 })
      : new THREE.LineBasicMaterial({ color: edge.type === 'smile' ? 0x38bdf8 : 0x94a3b8, transparent: true, opacity: 0.75 });

    const line = new THREE.Line(geo, mat);
    if (edge.isEx) line.computeLineDistances();
    scene.add(line);
    edgeLines.push({ line, edge });
  });
}

function applyFilters() {
  const showEx = toggleEx.checked;
  const highlightYellow = toggleYellow.checked;

  edgeLines.forEach(({ line, edge }) => {
    line.visible = edge.isEx ? showEx : true;
  });

  nodeRings.forEach(ring => {
    ring.visible = highlightYellow;
  });

  nodeMeshes.forEach((mesh, id) => {
    const p = personById.get(id);
    if (p?.isYellow) {
      mesh.material.emissive.setHex(highlightYellow ? 0x664d00 : 0x000000);
    }
  });
}

function resetHighlight() {
  nodeMeshes.forEach(m => {
    m.material.transparent = false;
    m.material.opacity = 1;
  });
  edgeLines.forEach(({ line }) => {
    line.material.opacity = line.material.isLineDashedMaterial ? 0.55 : 0.75;
  });
  applyFilters();
}

function selectPerson(personId) {
  const p = personById.get(personId);
  if (!p) return;

  const connected = new Set([personId]);
  const links = data.edges.filter(e => e.from === personId || e.to === personId);
  links.forEach(e => {
    connected.add(e.from);
    connected.add(e.to);
  });

  nodeMeshes.forEach((m, id) => {
    const active = connected.has(id);
    m.material.transparent = !active;
    m.material.opacity = active ? 1 : 0.15;
  });

  edgeLines.forEach(({ line, edge }) => {
    const isMine = edge.from === personId || edge.to === personId;
    line.visible = edge.isEx ? (toggleEx.checked && isMine) || (toggleEx.checked && !isMine) : true;
    line.material.opacity = isMine ? 1 : 0.08;
  });

  // Costruzione scheda nel drawer
  const groupsHtml = (p.groupIds || [])
    .map(gid => {
      const g = groupById.get(gid);
      if (!g) return '';
      return `<span class="badge ${g.isRed ? 'red' : ''}" data-group-id="${g.id}">${g.name}</span>`;
    })
    .join('');

  const linksHtml = links
    .map(e => {
      const otherId = e.from === personId ? e.to : e.from;
      const other = personById.get(otherId);
      const tag = e.isEx ? 'ex' : (e.type === 'smile' ? 'faccina' : 'link');
      return `<div class="list-item" data-person-id="${otherId}">${other?.name || otherId} <span class="search-tag">(${tag})</span></div>`;
    })
    .join('');

  drawerContent.innerHTML = `
    <h2>${p.name} ${p.isYellow ? '<span class="badge yellow">Giallo</span>' : ''}</h2>
    ${p.notes ? `<p style="font-size:0.86rem;color:#cbd5e1;margin-bottom:8px;">${p.notes}</p>` : ''}
    <h3>Gruppi</h3>
    <div>${groupsHtml || '<span class="search-tag">Nessun gruppo</span>'}</div>
    <h3>Collegamenti (${links.length})</h3>
    <div>${linksHtml || '<span class="search-tag">Nessun collegamento</span>'}</div>
  `;
  drawer.classList.remove('hidden');
  bindDrawerClicks();
}

function selectGroup(groupId) {
  const g = groupById.get(groupId);
  if (!g) return;

  const members = data.people.filter(p => (p.groupIds || []).includes(groupId));
  const memberIds = new Set(members.map(m => m.id));

  nodeMeshes.forEach((m, id) => {
    const active = memberIds.has(id);
    m.material.transparent = !active;
    m.material.opacity = active ? 1 : 0.12;
  });

  edgeLines.forEach(({ line, edge }) => {
    const inside = memberIds.has(edge.from) && memberIds.has(edge.to);
    line.material.opacity = inside ? 0.9 : 0.06;
  });

  const membersHtml = members
    .map(m => `<div class="list-item" data-person-id="${m.id}">${m.name} ${m.isYellow ? '★' : ''}</div>`)
    .join('');

  drawerContent.innerHTML = `
    <h2>${g.name} ${g.isRed ? '<span class="badge red">Rosso</span>' : ''}</h2>
    <h3>Membri (${members.length})</h3>
    <div>${membersHtml || '<span class="search-tag">Nessun membro</span>'}</div>
  `;
  drawer.classList.remove('hidden');
  bindDrawerClicks();
}

function bindDrawerClicks() {
  drawerContent.querySelectorAll('[data-person-id]').forEach(el => {
    el.addEventListener('click', () => selectPerson(el.dataset.personId));
  });
  drawerContent.querySelectorAll('[data-group-id]').forEach(el => {
    el.addEventListener('click', () => selectGroup(el.dataset.groupId));
  });
}

// Ricerca
searchInput.addEventListener('input', () => {
  const q = searchInput.value.trim().toLowerCase();
  if (!q) {
    searchResults.classList.add('hidden');
    return;
  }

  const matches = [
    ...data.people
      .filter(p => p.name.toLowerCase().includes(q))
      .map(p => ({ type: 'person', id: p.id, label: p.name })),
    ...data.groups
      .filter(g => g.name.toLowerCase().includes(q))
      .map(g => ({ type: 'group', id: g.id, label: g.name }))
  ].slice(0, 12);

  if (!matches.length) {
    searchResults.classList.add('hidden');
    return;
  }

  searchResults.innerHTML = matches
    .map(m => `<div class="search-item" data-type="${m.type}" data-id="${m.id}"><span>${m.label}</span><span class="search-tag">${m.type === 'person' ? 'Persona' : 'Gruppo'}</span></div>`)
    .join('');
  searchResults.classList.remove('hidden');

  searchResults.querySelectorAll('.search-item').forEach(item => {
    item.addEventListener('click', () => {
      searchResults.classList.add('hidden');
      searchInput.value = '';
      if (item.dataset.type === 'person') selectPerson(item.dataset.id);
      else selectGroup(item.dataset.id);
    });
  });
});

// Clic diretto sui nodi 3D
renderer.domElement.addEventListener('click', event => {
  pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects([...nodeMeshes.values()]);
  if (hits.length > 0) {
    selectPerson(hits[0].object.userData.personId);
  }
});

toggleEx.addEventListener('change', applyFilters);
toggleYellow.addEventListener('change', applyFilters);
btnReset.addEventListener('click', () => {
  drawer.classList.add('hidden');
  resetHighlight();
});
drawerClose.addEventListener('click', () => {
  drawer.classList.add('hidden');
  resetHighlight();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Loop di animazione
function animate() {
  requestAnimationFrame(animate);
  controls.update();
  // Orienta gli anelli gialli verso la camera
  nodeRings.forEach(ring => ring.lookAt(camera.position));
  renderer.render(scene, camera);
}
animate();
