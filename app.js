import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';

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
const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
dirLight.position.set(15, 20, 25);
scene.add(dirLight);
const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
rimLight.position.set(-18, -12, -15);
scene.add(rimLight);

// Sfera wireframe di riferimento ("reticolo cristallino")
const shellGeo = new THREE.IcosahedronGeometry(9.2, 2);
const shellMat = new THREE.MeshBasicMaterial({
  color: 0x1e293b,
  wireframe: true,
  transparent: true,
  opacity: 0.25
});
scene.add(new THREE.Mesh(shellGeo, shellMat));

let data = { groups: [], people: [], edges: [], groupEdges: [] };
const groupById = new Map();
const personById = new Map();
const nodeMeshes = new Map();       // id -> Mesh
const nodeRings = new Map();        // id -> anello giallo
const groupCentroids = new Map();   // groupId -> Vector3
const edgeLines = [];               // { line, edge }
const groupEdgeMeshes = [];         // { mesh, edge }

const ORBITAL_RES = 30;
const ORBITAL_BOUNDS = 12.5;
let groupOrbitalMesh = null;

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

// Aggiunge il toggle "collegamenti gruppi/conoscenze" nella barra filtri
const filtersBar = document.querySelector('.filters');
const macroLabel = document.createElement('label');
const toggleMacro = document.createElement('input');
toggleMacro.type = 'checkbox';
toggleMacro.id = 'toggle-macro';
toggleMacro.checked = true;
macroLabel.append(toggleMacro, ' collegamenti gruppi/conoscenze');
if (filtersBar && btnReset) {
  filtersBar.insertBefore(macroLabel, btnReset);
}

// Caricamento dati
fetch('./data.json')
  .then(r => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  })
  .then(json => {
    data = {
      groups: json.groups || [],
      people: json.people || [],
      edges: json.edges || [],
      groupEdges: json.groupEdges || []
    };
    if (data.meta?.defaults) {
      toggleEx.checked = Boolean(data.meta.defaults.showEx);
      toggleYellow.checked = data.meta.defaults.highlightYellow !== false;
      if (typeof data.meta.defaults.showMacroEdges === 'boolean') {
        toggleMacro.checked = data.meta.defaults.showMacroEdges;
      }
    }
    buildGraph();
    applyFilters();
  })
  .catch(err => {
    console.error('Errore nel caricamento di data.json:', err);
  });

function getSpherePosition(index, total, radius = 9) {
  const y = 1 - (index / Math.max(total - 1, 1)) * 2;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const theta = goldenAngle * index;
  return new THREE.Vector3(Math.cos(theta) * r * radius, y * radius, Math.sin(theta) * r * radius);
}

function computeGroupCentroids() {
  groupCentroids.clear();
  data.groups.forEach((g, idx) => {
    const members = data.people.filter(p => (p.groupIds || []).includes(g.id));
    if (!members.length) {
      groupCentroids.set(g.id, getSpherePosition(idx, Math.max(data.groups.length, 1), 6.5));
      return;
    }
    const sum = new THREE.Vector3();
    members.forEach(m => {
      const mesh = nodeMeshes.get(m.id);
      if (mesh) sum.add(mesh.position);
    });
    sum.divideScalar(members.length);
    groupCentroids.set(g.id, sum);
  });
}

function clearGroupOrbital() {
  if (!groupOrbitalMesh) return;
  scene.remove(groupOrbitalMesh);
  groupOrbitalMesh.geometry?.dispose();
  if (Array.isArray(groupOrbitalMesh.material)) {
    groupOrbitalMesh.material.forEach(m => m.dispose());
  } else {
    groupOrbitalMesh.material?.dispose();
  }
  groupOrbitalMesh = null;
}

function buildGroupOrbital(group, memberIds) {
  clearGroupOrbital();

  const positions = [];
  memberIds.forEach(id => {
    const mesh = nodeMeshes.get(id);
    if (mesh) positions.push(mesh.position);
  });
  if (!positions.length) return;

  const colorHex = group.color || (group.isRed ? '#f97316' : '#38bdf8');
  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    transparent: true,
    opacity: 0.34,
    roughness: 0.16,
    metalness: 0.05,
    clearcoat: 0.8,
    clearcoatRoughness: 0.14,
    depthWrite: false,
    side: THREE.FrontSide
  });

  const mc = new MarchingCubes(ORBITAL_RES, material, false, false, 60000);
  mc.scale.set(ORBITAL_BOUNDS, ORBITAL_BOUNDS, ORBITAL_BOUNDS);
  mc.isolation = 0.35;
  mc.reset();

  const res = ORBITAL_RES;
  const sigma = positions.length === 1 ? 0.22 : 0.19;
  const invTwoSigma2 = 1 / (2 * sigma * sigma);
  const pad = Math.ceil(sigma * 2.5 * res);

  const normPts = positions.map(p => new THREE.Vector3(
    THREE.MathUtils.clamp(p.x / (2 * ORBITAL_BOUNDS) + 0.5, 0.1, 0.9),
    THREE.MathUtils.clamp(p.y / (2 * ORBITAL_BOUNDS) + 0.5, 0.1, 0.9),
    THREE.MathUtils.clamp(p.z / (2 * ORBITAL_BOUNDS) + 0.5, 0.1, 0.9)
  ));

  if (mc.field instanceof Float32Array) {
    const field = mc.field;
    for (const pt of normPts) {
      const cx = Math.round(pt.x * res);
      const cy = Math.round(pt.y * res);
      const cz = Math.round(pt.z * res);

      const x0 = Math.max(1, cx - pad), x1 = Math.min(res - 2, cx + pad);
      const y0 = Math.max(1, cy - pad), y1 = Math.min(res - 2, cy + pad);
      const z0 = Math.max(1, cz - pad), z1 = Math.min(res - 2, cz + pad);

      for (let z = z0; z <= z1; z++) {
        const dz = z / res - pt.z;
        for (let y = y0; y <= y1; y++) {
          const dy = y / res - pt.y;
          for (let x = x0; x <= x1; x++) {
            const dx = x / res - pt.x;
            const d2 = dx * dx + dy * dy + dz * dz;
            field[x + y * res + z * res * res] += Math.exp(-d2 * invTwoSigma2);
          }
        }
      }
    }
  } else if (typeof mc.addBall === 'function') {
    normPts.forEach(pt => mc.addBall(pt.x, pt.y, pt.z, 0.14, 12));
  }

  mc.update();
  scene.add(mc);
  groupOrbitalMesh = mc;
}

function buildGraph() {
  groupById.clear();
  personById.clear();
  nodeMeshes.clear();
  nodeRings.clear();
  edgeLines.length = 0;
  groupEdgeMeshes.length = 0;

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

  // Archi individuali (livello micro)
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

  // Cricca automatica per i gruppi con fullClique: true in data.json
  const existingPairs = new Set(
    data.edges.map(e => [e.from, e.to].sort().join('::'))
  );
  const generatedPairs = new Set();

  data.groups.forEach(group => {
    if (!group.fullClique) return;

    const members = data.people
      .filter(p => (p.groupIds || []).includes(group.id))
      .map(p => p.id);

    const cliqueOnly = Boolean(group.cliqueOnly);

    for (let i = 0; i < members.length; i++) {
      for (let j = i + 1; j < members.length; j++) {
        const aId = members[i];
        const bId = members[j];
        const key = [aId, bId].sort().join('::');

        if (existingPairs.has(key) || generatedPairs.has(key)) continue;
        generatedPairs.add(key);

        const a = nodeMeshes.get(aId);
        const b = nodeMeshes.get(bId);
        if (!a || !b) continue;

        const geo = new THREE.BufferGeometry().setFromPoints([a.position, b.position]);
        const mat = new THREE.LineBasicMaterial({
          color: new THREE.Color(group.color || '#38bdf8'),
          transparent: true,
          opacity: cliqueOnly ? 0.45 : 0.35
        });
        const line = new THREE.Line(geo, mat);
        line.visible = !cliqueOnly;
        scene.add(line);

        edgeLines.push({
          line,
          edge: {
            from: aId,
            to: bId,
            type: 'clique',
            isEx: false,
            cliqueOnly,
            groupId: group.id
          }
        });
      }
    }
  });

  // Macro-fasci tra gruppi (livello macro, indipendente da groupIds condivisi)
  computeGroupCentroids();
  const seenPairs = new Set();

  data.groupEdges.forEach(edge => {
    const gA = groupById.get(edge.fromGroup);
    const gB = groupById.get(edge.toGroup);
    if (!gA || !gB || gA.id === gB.id) return;

    const pairKey = [gA.id, gB.id].sort().join('::');
    if (seenPairs.has(pairKey)) return;
    seenPairs.add(pairKey);

    const start = groupCentroids.get(gA.id);
    const end = groupCentroids.get(gB.id);
    if (!start || !end) return;

    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    if (len < 0.001) return;

    const cylGeo = new THREE.CylinderGeometry(0.18, 0.18, len, 14, 1, true);
    const colorHex = edge.isEx ? 0x64748b : (edge.type === 'smile' ? 0xfacc15 : 0xf97316);
    const cylMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: edge.isEx ? 0.35 : 0.72,
      side: THREE.DoubleSide
    });

    const mesh = new THREE.Mesh(cylGeo, cylMat);
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    scene.add(mesh);
    groupEdgeMeshes.push({ mesh, edge });
  });
}

function applyFilters() {
  const showEx = toggleEx.checked;
  const highlightYellow = toggleYellow.checked;
  const showMacro = toggleMacro.checked;

  edgeLines.forEach(({ line, edge }) => {
    if (edge.cliqueOnly) return;
    line.visible = edge.isEx ? showEx : true;
  });

  groupEdgeMeshes.forEach(({ mesh, edge }) => {
    const exOk = edge.isEx ? showEx : true;
    mesh.visible = showMacro && exOk;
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
  clearGroupOrbital();
  nodeMeshes.forEach(m => {
    m.material.transparent = false;
    m.material.opacity = 1;
  });
  edgeLines.forEach(({ line, edge }) => {
    if (edge.cliqueOnly) {
      line.visible = false;
      return;
    }
    line.material.opacity = line.material.isLineDashedMaterial ? 0.55 : 0.75;
  });
  groupEdgeMeshes.forEach(({ mesh, edge }) => {
    mesh.material.opacity = edge.isEx ? 0.35 : 0.72;
  });
  applyFilters();
}

function selectPerson(personId) {
  const p = personById.get(personId);
  if (!p) return;

  clearGroupOrbital();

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
    if (edge.cliqueOnly) {
      line.visible = false;
      return;
    }
    const isMine = edge.from === personId || edge.to === personId;
    line.material.opacity = isMine ? 1 : 0.08;
  });

  groupEdgeMeshes.forEach(({ mesh }) => {
    mesh.material.opacity = 0.15;
  });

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
    <h2>${p.name}${p.isYellow ? '<span class="badge yellow">Giallo</span>' : ''}</h2>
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

  buildGroupOrbital(g, memberIds);

  nodeMeshes.forEach((m, id) => {
    const active = memberIds.has(id);
    m.material.transparent = !active;
    m.material.opacity = active ? 1 : 0.12;
  });

  edgeLines.forEach(({ line, edge }) => {
    const inside = memberIds.has(edge.from) && memberIds.has(edge.to);
    if (edge.cliqueOnly) {
      line.visible = inside;
      line.material.opacity = inside ? 0.45 : 0;
      return;
    }
    line.material.opacity = inside ? 0.9 : 0.06;
  });

  const macroLinks = data.groupEdges.filter(
    e => e.fromGroup === groupId || e.toGroup === groupId
  );

  groupEdgeMeshes.forEach(({ mesh, edge }) => {
    const mine = edge.fromGroup === groupId || edge.toGroup === groupId;
    mesh.material.opacity = mine ? 0.95 : 0.1;
  });

  const macroHtml = macroLinks
    .map(e => {
      const otherId = e.fromGroup === groupId ? e.toGroup : e.fromGroup;
      const other = groupById.get(otherId);
      const tag = e.isEx ? 'ex' : e.type;
      return `<div class="list-item" data-group-id="${otherId}">${other?.name || otherId} <span class="search-tag">(${tag})</span></div>`;
    })
    .join('');

  const membersHtml = members
    .map(m => `<div class="list-item" data-person-id="${m.id}">${m.name}${m.isYellow ? '★' : ''}</div>`)
    .join('');

  drawerContent.innerHTML = `
    <h2>${g.name}${g.isRed ? '<span class="badge red">Rosso</span>' : ''}</h2>
    <h3>Relazioni macro (${macroLinks.length})</h3>
    <div>${macroHtml || '<span class="search-tag">Nessuna relazione macro</span>'}</div>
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
toggleMacro.addEventListener('change', applyFilters);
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
  nodeRings.forEach(ring => ring.lookAt(camera.position));
  renderer.render(scene, camera);
}
animate();
