# reticolo-corso-3d

https://mattia-sivilotti.github.io/reticolo-corso-3d/


# Come aggiungere roba nuova senza sbagliare:

--> Nuovo gruppo o sottogruppo: aggiungi un oggetto in groups. 
    Se è un sottogruppo, metti l'id del gruppo padre in parentId (altrimenti null). 
    Imposta "isRed": true solo se vuoi il bordo/badge rosso.

--> Nuova persona: aggiungi un oggetto in people con un id univoco (senza spazi, es. p_luca) e inserisci in groupIds tutti i gruppi e sottogruppi a cui appartiene.
    Usa "isYellow": true per l'evidenziazione gialla.

--> Nuovo collegamento: aggiungi un oggetto in edges usando from e to uguali agli id in people. 
    Imposta "type": "smile" per la faccina sorridente, "link" per conoscenza normale, e "isEx": true per gli ex collegamenti.
    
    
Nota sul app.js attuale: la tua versione minimale disegna i collegamenti tra persone (smile/link/ex), mentre il collegamento "tra gruppi" qui è rappresentato dal legame smile tra p_ele e p_giuse (così resta coerente con i due sottogruppi).

# Regole di sintassi JSON (da controllare prima del commit):
--> Niente virgola dopo l'ultimo elemento di una lista [...] o di un oggetto {...}.

--> Tutte le chiavi e le stringhe tra virgolette doppie "...".

--> Dopo ogni commit su GitHub, attendi 1–2 minuti e fai un ricaricamento forzato (Ctrl+F5 / Cmd+Shift+R) per bypassare la cache del browser.

# Esempio generale:

{
  "meta": {
    "title": "Reticolo Corso",
    "defaults": {
      "showEx": false,
      "highlightYellow": true
    }
  },
  
  
  "groups": [
    {
      "id": "grp_esempio",
      "name": "Nome Gruppo",
      "parentId": null,
      "isRed": false,
      "color": "#4ea8de"
    },
    {
      "id": "sub_esempio",
      "name": "Sottogruppo",
      "parentId": "grp_esempio",
      "isRed": false,
      "color": "#72efdd"
    }
  ],
  
  
  "people": [
    {
      "id": "p_1",
      "name": "Nome Cognome",
      "groupIds": ["grp_esempio", "sub_esempio"],
      "isYellow": false,
      "notes": ""
    }
  ],
  
  
  "edges": [
    {
      "from": "p_1",
      "to": "p_2",
      "type": "smile",
      "isEx": false
    }
  ]
}

# Esempio specifico:
Segna come esempio un gruppo con "Sivi" e "Marti" e "Ele" e un collegamento con un secondo gruppo (quello definito prima come faccina sorridente) contenente "Lippi" e "Giuse". Ci sono poi un sottogruppo Ele-Giuse e un sottogruppo Ele-Marti.

{
  "meta": {
    "title": "Reticolo Corso",
    "defaults": {
      "showEx": false,
      "highlightYellow": true
    }
  },
  
  
  "groups": [
    {
      "id": "grp_sivi_marti_ele",
      "name": "Gruppo Sivi-Marti-Ele",
      "parentId": null,
      "isRed": false,
      "color": "#38bdf8"
    },
    {
      "id": "grp_lippi_giuse",
      "name": "Gruppo Lippi-Giuse",
      "parentId": null,
      "isRed": true,
      "color": "#f97316"
    },
    {
      "id": "sub_ele_giuse",
      "name": "Ele-Giuse",
      "parentId": "grp_sivi_marti_ele",
      "isRed": false,
      "color": "#7dd3fc"
    },
    {
      "id": "sub_ele_marti",
      "name": "Ele-Marti",
      "parentId": "grp_sivi_marti_ele",
      "isRed": false,
      "color": "#bae6fd"
    }
  ],
  
  
  "people": [
    {
      "id": "p_sivi",
      "name": "Sivi",
      "groupIds": ["grp_sivi_marti_ele"],
      "isYellow": false,
      "notes": ""
    },
    {
      "id": "p_marti",
      "name": "Marti",
      "groupIds": ["grp_sivi_marti_ele", "sub_ele_marti"],
      "isYellow": false,
      "notes": ""
    },
    {
      "id": "p_ele",
      "name": "Ele",
      "groupIds": ["grp_sivi_marti_ele", "sub_ele_giuse", "sub_ele_marti"],
      "isYellow": false,
      "notes": ""
    },
    {
      "id": "p_lippi",
      "name": "Lippi",
      "groupIds": ["grp_lippi_giuse"],
      "isYellow": false,
      "notes": ""
    },
    {
      "id": "p_giuse",
      "name": "Giuse",
      "groupIds": ["grp_lippi_giuse", "sub_ele_giuse"],
      "isYellow": false,
      "notes": ""
    }
  ],
  
  
  "edges": [
    {
      "from": "p_sivi",
      "to": "p_marti",
      "type": "link",
      "isEx": false
    },
    {
      "from": "p_sivi",
      "to": "p_ele",
      "type": "link",
      "isEx": false
    },
    {
      "from": "p_marti",
      "to": "p_ele",
      "type": "link",
      "isEx": false
    },
    {
      "from": "p_lippi",
      "to": "p_giuse",
      "type": "link",
      "isEx": false
    },
    {
      "from": "p_ele",
      "to": "p_giuse",
      "type": "smile",
      "isEx": false
    }
  ]
}
