import { CloseWindowPrompt } from './app/prompts'
import { Shell } from './app/Shell'
import { FlashToast } from './app/FlashToast'
import { useFlash } from './app/useFlash'
import { useVault } from './app/useVault'
import { VaultDialogs } from './app/VaultDialogs'
import { PasswordDialog } from './components/dialogs/PasswordDialog'
import { VaultErrorScreen } from './components/shell/VaultErrorScreen'
import { WelcomeView } from './components/overview/WelcomeView'
import { usePref } from './hooks/usePref'
import { useNewVersion } from './hooks/useNewVersion'
import { languagePref } from './lib/appPrefs'
import { errorDetail, VaultUnreadableError } from './lib/errors'
import { tr } from './lib/i18n/tr'

/** Opens the vault, then shows `Shell`; or whatever is needed before that. */
export default function App() {
  // Every text is read again when the language changes.
  usePref(languagePref)
  const [toast, flash] = useFlash()
  const vault = useVault(flash)
  const { state } = vault
  const [newVersion, setNewVersion] = useNewVersion(state.status === 'open')

  const screen = () => {
    switch (state.status) {
      case 'opening':
        return (
          <div className="boot">
            <div className="boot-brand">{tr('TWICE')}</div>
            <p>{tr('Opening vault…')}</p>
          </div>
        )
      case 'failed':
        return state.error instanceof VaultUnreadableError ? (
          <VaultErrorScreen detail={errorDetail(state.error)} />
        ) : (
          <div className="boot-error">
            <h1>{tr('TWICE')}</h1>
            <p>{errorDetail(state.error)}</p>
          </div>
        )
      case 'locked':
        return (
          <PasswordDialog
            mode="unlock"
            vaultName={vault.active.name}
            busy={vault.busy}
            error={vault.dialogError}
            onSubmit={(password) => void vault.unlock(password)}
          />
        )
      case 'welcome':
        return (
          <WelcomeView
            busy={vault.busy}
            onNewProject={() => vault.start(false)}
            onDemo={() => vault.start(true)}
            onImport={vault.importFile}
          />
        )
      case 'open':
        return (
          <Shell
            key={state.session}
            startPage={state.page}
            vault={vault}
            newVersion={newVersion}
            onUpdateCheck={setNewVersion}
            flash={flash}
          />
        )
    }
  }

  return (
    <>
      {screen()}
      <VaultDialogs vault={vault} />
      <CloseWindowPrompt />
      {toast ? <FlashToast {...toast} /> : null}
    </>
  )
}
