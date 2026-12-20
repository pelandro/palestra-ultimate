// Copia automatica dei dati (solo app nativa, impostazione «Copia automatica dei dati» accesa): una volta al giorno si scrive un file di
// backup nella cartella dell'app, visibile in «File». È una copia sullo stesso telefono: non sostituisce il backup salvato altrove e non
// aggiorna la data dell'ultimo backup esportato. Se qualcosa non va non si fa nulla: il backup manuale resta com'è.
import { nativa, salvaBackupNativo } from './piattaforma.js';
import { dateStr } from '../core/dates.js';

export async function copiaAutomatica(repo, settings) {
  try {
    if (!nativa() || !settings?.backupAutomatico) return false;
    const oggi = dateStr();
    if (settings.ultimaCopiaAutomatica === oggi) return false;
    if (!(await repo.hasData())) return false;
    const ok = await salvaBackupNativo(`palestra-backup-${oggi}.json`, JSON.stringify(await repo.exportBackup()));
    if (ok) { await repo.saveSettings({ ultimaCopiaAutomatica: oggi }); settings.ultimaCopiaAutomatica = oggi; }
    return ok;
  } catch { return false; }
}
