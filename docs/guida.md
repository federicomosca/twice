# Guida al codice di Twice

Come è fatto Twice, da dove cominciare a leggerlo e come cambiarlo senza rompere i dati.

## L’idea in un minuto

Twice è una pagina web (React) dentro una finestra di Windows (Tauri). Un **vault** è un database SQLite intero, tenuto in memoria mentre lavori e salvato come un solo file. Il contenuto dei documenti importati sta accanto, un file cifrato per ognuno: così salvare resta veloce.

```text
 src/components     le pagine e i loro pezzi
        │  leggono e scrivono
        ▼
 src/db             le query sul vault aperto
        │  persistDatabase(): salva poco dopo ogni modifica
        ▼
 src/vault          il vault come file: aprirlo, salvarlo, la password, le copie
        │  comandi per nome, tramite src/lib/desktop.ts
        ▼
 src-tauri/src      Rust: file, backup, finestra, Windows
```

Nel browser (`npm run dev`) la parte Rust non c’è e il vault finisce nel `localStorage`. È il modo più comodo per lavorare all’interfaccia.

## I nomi

Il codice e le tabelle usano i nomi che vedi nell’app con la lingua inglese. Le tabelle principali:

| Nell’app | Nel codice | Tabelle |
| --- | --- | --- |
| Account, Project | `account`, `project` | `accounts`, `projects` |
| Topic | `topic` | `topics` |
| Item | `item` | `items` |
| Appuntamento | `appointment`; un suo giorno è una `Occurrence` | `appointments`, una riga anche per una serie |
| Quick Item | un `item` con `topic_id` nullo | `items` |
| Books | `book`, `chapter`, `bookPage` | `books`, `book_chapters`, `book_pages`, `book_page_links`, `book_page_documents` |
| Progress | `ProgressReport` (un giorno), `ProgressEntry` (un progetto in quel giorno) | `progress_reports`, `progress_entries` |
| Knowledge | `knowledge` | `knowledge_pages`, `knowledge_page_topics`, `knowledge_fields`, `knowledge_templates` |
| Pickup, Pipeline | `pickup`, `pipeline` | nessuna, leggono gli Item |
| Documents | `document`; il suo contenuto è un `file` | `project_documents`, `note_documents`, `entity_documents`, `book_page_documents`, `loose_documents`; `files` |
| Dashboard del team | `dashboard` | nessuna: legge i Topic e gli Item. Il tuo nome è in `people`; i colleghi lì e `assignments` non si usano più |
| Vault | `vault` | un file per vault; le sue scelte in `vault_settings` |

Due nomi sono diversi: la cartella `workspaces` su disco e l’elenco dei vault in `twice.workspaces.v1`. Cambiarli avrebbe messo a rischio i file senza alcun vantaggio.

La gerarchia è Account → Project → Topic → Item. L’account può mancare.

## Le cartelle

| Dove | Che cosa |
| --- | --- |
| `src/main.tsx`, `src/App.tsx` | l’avvio: tema, lingua, apertura del vault |
| `src/app/` | tutto ciò che sta intorno alle pagine: navigazione, scorciatoie, cambio di vault, finestre |
| `src/components/` | le pagine, una cartella per area; `common`, `fields` e `dialogs` sono i pezzi usati da più pagine |
| `src/db/` | le tabelle e le query, un file per argomento |
| `src/vault/` | il vault come file: apertura, salvataggio, password, copie di sicurezza |
| `src/lib/` | la logica senza interfaccia: timer, date, preferenze, esportazioni |
| `src/hooks/` | la logica di `lib` in forma utile ai componenti |
| `src/styles/` | gli stili, un file per area |
| `src/changelog.json` | le novità di ogni versione, in inglese e in italiano |
| `src-tauri/src/` | la parte Rust, un modulo per area |
| `src/test/`, `*.test.ts` | i test, accanto a ciò che provano |

## In che ordine leggerlo

Non serve leggere tutto. La prima tappa, circa 1.500 righe, basta per capire il resto e per fare quasi ogni modifica.

### Prima tappa: come è fatta l’app

1. `src/db/schema.ts`: le tabelle. Dice di che cosa è fatta l’app.
2. `src/db/rows.ts`: le poche funzioni con cui si legge e si scrive ogni tabella (`allRows`, `oneRow`, `insertRow`, `updateRow`, `deleteRow`…). Poi `src/db/items.ts`: come le usa un argomento.
3. `src/App.tsx`, poi `src/app/Shell.tsx`: dall’avvio al vault aperto.
4. `src/app/AppContext.ts`: che cosa può chiedere una pagina all’app (`open`, `refresh`, `flash`, `create`…).
5. `src/app/Page.tsx`: l’elenco di tutte le pagine.
6. `src/components/item/ItemEditor.tsx`: una pagina intera, fatta con i pezzi comuni.
7. `src/app/useItemActions.ts` e `src/app/useRefresh.ts`: che cosa succede quando cambi un Item.

### Seconda tappa: il vault

È la parte più delicata, perché un errore qui può costare i dati. Leggila quando la prima ti è chiara.

1. `src/vault/current.ts`: il vault aperto, che le query raggiungono con `getDatabase`.
2. `src/vault/openVault.ts`: come si apre un vault e come si passa a un altro.
3. `src/vault/saveVault.ts`: quando e come si salva.
4. `src/vault/password.ts`, poi `crypto.ts`: la password e la cifratura.
5. `src/vault/desktopStore.ts` e `src-tauri/src/lib.rs`: il confine con Rust, visto dai due lati.
6. `src/vault/upgrade.ts`: come un vault riceve le tabelle nuove.
7. `src/vault/attachments.ts`: i file dei documenti, dall’importazione a quando si possono cancellare.

### Quando ti serve

- **Una pagina:** cercala in `src/app/Page.tsx` e parti dal suo componente.
- **Una query:** gli altri file di `src/db` seguono lo schema di `items.ts`. L’ordine degli elenchi è tutto in `src/lib/sort.ts`.
- **Il timer:** `src/lib/timer.ts`, tutto in un file.
- **Le preferenze:** `src/lib/pref.ts` e l’elenco in `src/lib/appPrefs.ts`.
- **I backup:** `autoBackup.ts` (copie datate) e `liveCopy.ts` (copia sempre aggiornata), in `src/vault`. I documenti vanno nella cartella `twice-attachments` accanto alle copie.
- **Esporta e Importa:** `src/vault/vaultFile.ts`. Un file `.twice` è un tar: il vault, poi i documenti. Se il vault aperto ha già dei dati, `ImportWhereDialog` chiede dove metterli: in un nuovo vault, insieme a quelli che ci sono (`src/vault/addToVault.ts`) o al loro posto. Prima degli ultimi due si salva un backup `before-import-…`: restano i tre più recenti, con i loro documenti per 30 giorni.
- **Le esportazioni:** `timePdf.ts` e `knowledgeOdt.ts`, in `src/lib`. Ognuna sta per conto suo.
- **La dashboard del team:** `src/db/dashboard.ts`, poi `src/lib/dashboard`. Vedi sotto.

### Mai, se non per curiosità

- `src/lib/i18n/it.ts` e `src/changelog.json`: solo testi.
- `src/db/seed.ts`: i dati di esempio.

## Il giro di una modifica

Che cosa succede quando segni un Item come fatto:

1. `ItemEditor` chiama `change(item, { status: 'done' })` di `useItemActions`.
2. `updateItem` in `src/db/items.ts` decide che cosa cambia (la data di fine, la priorità…) e lo scrive con `updateRow`, che chiede anche il salvataggio.
3. `refresh()` fa rileggere il vault: `readTree` (`src/db/tree.ts`) legge in una volta progetti, Topic e Item, poi la pagina e la barra laterale si ridisegnano con i dati nuovi. Non ci sono copie dei dati da tenere allineate.
4. Poco dopo, `src/vault/saveVault.ts` salva il vault intero, cifrato se ha una password.
5. Nell’app per Windows il salvataggio arriva a `save_db_dump` in `src-tauri/src/vault.rs`. Il file nuovo è scritto accanto al vecchio e poi lo sostituisce, così un errore non lascia un vault a metà.

Da qui la regola principale: **dopo aver scritto nel vault, chiama `refresh()`**.

Mentre scrivi in una nota o in un titolo ogni tasto finisce subito nel vault, ma la rilettura aspetta una pausa di 300 ms, così la scrittura resta fluida anche con migliaia di Item. Se ne occupa `src/app/useRefresh.ts`: le pagine non devono saperlo.

## La dashboard del team

Un team senza un capo: ognuno condivide il proprio lavoro e legge quello degli altri. Nella cartella condivisa ci sono due tipi di file:

- **un file di dati per vault**, `twice-dashboard-1a2b3c4d.js`: lo scrive solo il Twice di quel vault, così due persone non scrivono mai lo stesso file;
- **una pagina sola**, `twice-dashboard.html`: carica i file di dati e ha tre viste: Situazione attuale, persona per persona; In evidenza, per progetto; Scadenze, per giorno.

I dati dei colleghi si vedono solo nella pagina: non entrano mai nel vault.

1. `src/db/dashboard.ts` sceglie che cosa esce (`collectDashboard`) e quando si scrive. `src/lib/dashboard/data.ts` è la forma dei dati.
2. `src/lib/dashboard/notes.ts` trasforma le note in un albero di poche parti conosciute, senza immagini né HTML. `urls.ts` ripulisce gli indirizzi di Topic e Item da nomi utente, password e token.
3. `src/lib/dashboard/page.ts` prepara la pagina; `browser.js` e `browser.css` girano nel browser di chi la apre, senza Twice. Le viste sono in `VIEWS`. I colori sono una copia di quelli di `src/styles/theme.css`: se cambi quelli, cambia anche questi. Aperta, la pagina si ricarica da sola ogni 30 secondi, ma non mentre leggi un Topic o un Item, stampi o selezioni del testo; vista e filtri stanno nell’indirizzo, dopo il `#`, e così restano. Al suo posto si stampa un report, con tutti i dettagli di ogni Topic e Item, o solo di quelli scelti nella finestra di Esporta PDF.
4. `src-tauri/src/dashboard.rs` scrive, elenca e rimuove i file, e accetta solo quei nomi.

I dati sono uno script con una sola chiamata, `twiceDashboard({…})`, perché una pagina aperta dal disco non può leggere altri file in un altro modo.

Se cambi la pagina, aumenta `PAGE_VERSION` in `page.ts`: la pagina viene riscritta solo quando cambia quel numero o l’elenco delle persone, e un Twice vecchio non sostituisce mai una pagina più nuova. Se cambi i dati in modo che una pagina già scritta non li capisca, aumenta `DATA_FORMAT` in `data.ts` e `FORMAT` in `browser.js`.

## Come si fa a…

### Aggiungere una proprietà agli Item

1. Aggiungi la colonna in `schema.ts` e aumenta di uno `VAULT_VERSION` in `src/vault/upgrade.ts`. I vault esistenti ricevono la colonna da soli. Serve un passo in `STEPS`, nello stesso file, solo se bisogna anche convertire dati già salvati.
2. Aggiungila al tipo `Item` in `types.ts` e a `ItemPatch` in `items.ts`. Serve anche in `mapItem` solo se va convertita, come i sì e no, che nel vault sono 1 e 0.
3. Mostrala in `ItemEditor.tsx` con un `PropRow`.

Non cancellare colonne: i vault vecchi le hanno. Alcune, come `gitlab_url` dei progetti, l’app non le usa più. Per rinominarne una serve un passo che la rinomini prima di `alignTables`; altrimenti nasce una colonna nuova e vuota accanto alla vecchia.

Un vault salvato da una versione più recente dell’app viene rifiutato, senza toccarlo. Lo stesso vale per uno più vecchio di `OLDEST_VERSION`.

### Aggiungere una tabella legata a progetti, Topic o Item

Se la tabella dice a chi appartiene con `project_id`, `topic_id` o `item_id`, basta `ON DELETE CASCADE` in `schema.ts`. Se usa `owner_kind` e `owner_id`, aggiungila anche all’elenco in `src/db/deletions.ts`, l’unico posto che cancella ciò che è collegato.

`src/vault/addToVault.ts`, che aggiunge un vault a un altro, la copia da solo. Se una colonna è unica (un nome, un giorno), stabilisci lì che cosa succede ai doppioni.

### Aggiungere una pagina

1. Aggiungi il suo nome a `NavSelection` in `src/db/types.ts`.
2. Collega il componente in `src/app/Page.tsx` e dalle un nome in `src/lib/navLabel.ts` (se lo dimentichi, TypeScript lo segnala).
3. Aggiungi il pulsante in `components/sidebar/Sidebar.tsx`.

### Aggiungere una preferenza

- Se vale per questo PC, una riga in `src/lib/appPrefs.ts`; nei componenti si legge con `usePref`.
- Se appartiene al vault, va nelle sue tabelle, con `src/db/vaultConfig.ts`.

### Aggiungere un testo

Scrivilo in inglese dove serve, dentro `tr('…')`, e aggiungi la traduzione in `src/lib/i18n/it.ts`. Se manca, si vede l’inglese.

### Chiamare qualcosa di Windows

1. Scrivi la funzione in un modulo di `src-tauri/src` con `#[tauri::command]`.
2. Aggiungila all’elenco in `lib.rs`.
3. Chiamala da `desktopStore.ts` con `run('nome_del_comando', { … })`. Gli argomenti sono `camelCase` in TypeScript e `snake_case` in Rust.

### Cambiare un colore o uno stile

I colori sono in `src/styles/theme.css`, chiari e scuri. Il resto è nel file dell’area. L’ordine in `src/styles/index.css` conta: a parità di peso vince il file che viene dopo.

## Regole da non rompere

- **Un vault che non si legge non è un vault vuoto.** Se il file c’è ma non si apre, l’app lo dice e non lo sovrascrive. Vale in `openVault.ts` e in `vault.rs`.
- **I file si scrivono solo con `replace_file`** (Rust), che non lascia mai un file a metà.
- **Un vault cifrato non si salva mai in chiaro.** Se la chiave manca, il salvataggio si ferma e l’app lo dice. Vale in `saveVault.ts`.
- **La password non si salva mai.** La chiave, ricavata con Argon2id, resta in memoria finché il vault è aperto. Senza password i dati non si recuperano.
- **I documenti aperti sono copie in chiaro**, nella cartella `opened-docs`: spariscono dopo 30 minuti senza modifiche, al blocco, all’uscita e all’avvio. Se ne occupa `documents.rs`.
- **I valori entrano nelle query come parametri** (`:id`), mai incollati nel testo SQL.
- **Le note non caricano nulla da internet** e i file che possono avviare un programma o uno script non si aprono con un clic: si mostrano nella loro cartella.
- **Le impostazioni del vault valgono per i record nuovi.** Quelli esistenti cambiano solo se lo chiedi nella finestra che appare al salvataggio (`ExistingRecordsDialog.tsx`, `src/db/existing.ts`).
- **Alla dashboard del team arriva solo ciò che `collectDashboard` elenca.** I dati dei colleghi si mostrano come testo, mai come HTML.
- **Una cartella scelta dall’utente non si crea da sola:** se manca, di solito è un disco scollegato.

## Controllare e pubblicare

```bash
npm run dev      # l’app nel browser, su http://127.0.0.1:5173
npm test         # i test
npm run lint     # errori tipici: basta un avviso per farlo fallire
npm run build    # controllo dei tipi e versione finale
npm run tauri:dev   # l’app per Windows, in prova (serve Rust)
```

Per i test di Rust: `cargo test --lib` dentro `src-tauri`, dopo un `npm run build`. Su GitHub gli stessi controlli partono a ogni pull request.

I test più importanti sono `vaultSafety.test.ts` (il vault non si perde), `addToVault.test.ts` (importare non fa perdere ciò che c’è), `upgrade.test.ts` (un vault già salvato si apre ancora, con tutto dentro) e `deletions.test.ts` (che cosa sparisce insieme a un record). Se tocchi `schema.ts` o un file di `src/vault`, devono passare.

Per una nuova versione:

1. Aggiorna il numero in `package.json`, `src-tauri/Cargo.toml` e `src-tauri/tauri.conf.json`, con i rispettivi file di lock.
2. Scrivi le novità in `src/changelog.json`, in inglese e in italiano, e lancia `npm run changelog`: riscrive `CHANGELOG.md`. L’app le legge dallo stesso file.
3. Lancia `npm test`: un test segnala se i numeri non coincidono o se manca un testo.
4. Crea il tag `v…`.
