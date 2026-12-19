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

# Regole di sintassi JSON (da controllare prima del commit)
--> Niente virgola dopo l'ultimo elemento di una lista [...] o di un oggetto {...}.

--> Tutte le chiavi e le stringhe tra virgolette doppie "...".

--> Dopo ogni commit su GitHub, attendi 1–2 minuti e fai un ricaricamento forzato (Ctrl+F5 / Cmd+Shift+R) per bypassare la cache del browser.
