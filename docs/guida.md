# Guida al codice di Twice

Come è fatto Twice, da dove cominciare a leggerlo e come cambiarlo senza rompere i dati.

## L’idea in un minuto

Twice è una pagina web (React) dentro una finestra di Windows (Tauri). Un **vault** è un database SQLite intero, tenuto in memoria mentre lavori e salvato come un solo file.

```text
 src/components     le pagine e i loro pezzi
        │  leggono e scrivono
        ▼
 src/db             le query sul vault aperto
        │  persistDatabase(): salva poco dopo ogni modifica
        ▼
 src/db/client.ts   il vault in memoria, il salvataggio, la password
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
| Quick Item | un `item` con `topic_id` nullo | `items` |
| Books | `book`, `chapter`, `bookPage` | `books`, `book_chapters`, `book_pages`, `book_page_links`, `book_page_documents` |
| Progress | `ProgressReport` (un giorno), `ProgressEntry` (un progetto in quel giorno) | `progress_reports`, `progress_entries` |
| Knowledge | `knowledge` | `knowledge_pages`, `knowledge_page_topics`, `knowledge_fields`, `knowledge_templates` |
| Pickup, Pipeline | `pickup`, `pipeline` | nessuna, leggono gli Item |
| Vault | `vault` | un file per vault; le sue scelte in `vault_settings` |

Fino alla 3.2.0 molti nomi erano altri (`temi`, `sals`, `lessons`, `manual`, `workspace`…). Restano solo dove servono a leggere i dati di allora: `src/db/oldNames.ts` per i vault, `src/lib/migrateLegacyStorage.ts` per le preferenze. Sono rimasti anche la cartella `workspaces` su disco e l’elenco dei vault in `twice.workspaces.v1`: spostarli avrebbe messo a rischio i file senza alcun vantaggio.

La gerarchia è Account → Project → Topic → Item. L’account può mancare.

## Le cartelle

| Dove | Che cosa |
| --- | --- |
| `src/main.tsx`, `src/App.tsx` | l’avvio: tema, lingua, apertura del vault |
| `src/app/` | tutto ciò che sta intorno alle pagine: navigazione, scorciatoie, cambio di vault, finestre |
| `src/components/` | le pagine, una cartella per area; `common`, `fields` e `dialogs` sono i pezzi usati da più pagine |
| `src/db/` | le tabelle e le query, un file per argomento |
| `src/lib/` | la logica senza interfaccia: timer, date, preferenze, cifratura, esportazioni |
| `src/hooks/` | la logica di `lib` in forma utile ai componenti |
| `src/styles/` | gli stili, un file per area |
| `src-tauri/src/` | la parte Rust, un modulo per area |
| `src/test/`, `*.test.ts` | i test, accanto a ciò che provano |

## In che ordine leggerlo

Una decina di file bastano a capire il resto. Nell’ordine:

1. `src/db/schema.ts`: le tabelle. Dice di che cosa è fatta l’app.
2. `src/db/rows.ts`: le poche funzioni con cui si legge e si scrive ogni tabella (`allRows`, `oneRow`, `insertRow`, `updateRow`, `deleteRow`…). Poi `src/db/items.ts`: come le usa un argomento. Gli altri file di `src/db` seguono lo stesso schema. L’ordine degli elenchi è tutto in `src/lib/sort.ts`.
3. `src/App.tsx`, poi `src/app/Shell.tsx`: dall’avvio al vault aperto.
4. `src/app/AppContext.ts`: che cosa può chiedere una pagina all’app (`open`, `refresh`, `flash`, `create`…).
5. `src/app/Page.tsx`: l’elenco di tutte le pagine.
6. `src/components/item/ItemEditor.tsx`: una pagina intera, fatta con i pezzi comuni.
7. `src/app/useItemActions.ts`: che cosa succede quando cambi un Item.
8. `src/lib/timer.ts`: il timer, tutto in un file.
9. `src/db/client.ts`: apertura, salvataggio e password. È il file più delicato: leggilo quando il resto ti è chiaro.
10. `src/db/desktopStore.ts` e `src-tauri/src/lib.rs`: il confine con Rust, visto dai due lati.

## Il giro di una modifica

Che cosa succede quando segni un Item come fatto:

1. `ItemEditor` chiama `change(item, { status: 'done' })` di `useItemActions`.
2. `updateItem` in `src/db/items.ts` decide che cosa cambia (la data di fine, la priorità…) e lo scrive con `updateRow`, che chiede anche il salvataggio.
3. `refresh()` fa rileggere il vault: `readTree` (`src/db/tree.ts`) legge in una volta progetti, Topic e Item, poi la pagina e la barra laterale si ridisegnano con i dati nuovi. Non ci sono copie dei dati da tenere allineate.
4. Poco dopo, `client.ts` salva il vault intero, cifrato se ha una password.
5. Nell’app per Windows il salvataggio arriva a `save_db_dump` in `src-tauri/src/vault.rs`. Il file nuovo è scritto accanto al vecchio e poi lo sostituisce, così un errore non lascia un vault a metà.

Da qui la regola principale: **dopo aver scritto nel vault, chiama `refresh()`**.

Mentre scrivi in una nota o in un titolo ogni tasto finisce subito nel vault, ma la rilettura aspetta una pausa di 300 ms, così la scrittura resta fluida anche con migliaia di Item. Se ne occupa `src/app/useRefresh.ts`: le pagine non devono saperlo.

## Come si fa a…

### Aggiungere una proprietà agli Item

1. Aggiungi la colonna in `schema.ts` e aumenta di uno `VAULT_VERSION` in `upgrade.ts`. I vault esistenti ricevono la colonna da soli. Serve un passo in `STEPS` solo se bisogna anche convertire dati già salvati.
2. Aggiungila al tipo `Item` in `types.ts` e a `ItemPatch` in `items.ts`. Serve anche in `mapItem` solo se va convertita, come i sì e no, che nel vault sono 1 e 0.
3. Mostrala in `ItemEditor.tsx` con un `PropRow`.

Non cancellare colonne: i vault vecchi le hanno. Alcune, come `gitlab_url` dei progetti, l’app non le usa più. Per rinominarne una serve un passo che la rinomini prima di `alignTables`, come fa `oldNames.ts`; altrimenti nasce una colonna nuova e vuota accanto alla vecchia.

Un vault salvato da una versione più recente dell’app viene rifiutato, senza toccarlo.

### Aggiungere una tabella legata a progetti, Topic o Item

Se la tabella dice a chi appartiene con `project_id`, `topic_id` o `item_id`, basta `ON DELETE CASCADE` in `schema.ts`. Se usa `owner_kind` e `owner_id`, aggiungila anche all’elenco in `src/db/deletions.ts`, l’unico posto che cancella ciò che è collegato.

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

- **Un vault che non si legge non è un vault vuoto.** Se il file c’è ma non si apre, l’app lo dice e non lo sovrascrive. Vale in `client.ts` e in `vault.rs`.
- **I file si scrivono solo con `replace_file`** (Rust), che non lascia mai un file a metà.
- **La password non si salva mai.** La chiave resta in memoria finché il vault è aperto. Senza password i dati non si recuperano.
- **I valori entrano nelle query come parametri** (`:id`), mai incollati nel testo SQL.
- **Le note non caricano nulla da internet** e i file che possono avviare un programma non si aprono con un clic: si mostrano nella loro cartella.
- **Una cartella scelta dall’utente non si crea da sola:** se manca, di solito è un disco scollegato.

## Controllare e pubblicare

```bash
npm run dev      # l’app nel browser, su http://127.0.0.1:5173
npm test         # i test
npm run lint     # errori tipici
npm run build    # controllo dei tipi e versione finale
npm run tauri:dev   # l’app per Windows, in prova (serve Rust)
```

Per i test di Rust: `cargo test --lib` dentro `src-tauri`, dopo un `npm run build`. Su GitHub gli stessi controlli partono a ogni pull request.

I test più importanti sono `vaultSafety.test.ts` (il vault non si perde), `oldVaults.test.ts` (i vault vecchi si aprono ancora) e `deletions.test.ts` (che cosa sparisce insieme a un record). Se tocchi `client.ts`, `schema.ts` o `upgrade.ts`, devono passare.

Per una nuova versione: aggiorna il numero in `package.json`, `src-tauri/Cargo.toml` e `src-tauri/tauri.conf.json` (con i rispettivi file di lock), scrivi le novità in `CHANGELOG.md`, `changelogData.ts` e `i18n/changelogIt.ts`, poi crea il tag `v…`.
