// Configurazione Vite usata SOLO dai test automatici: identica a quella dell'app,
// ma ogni import di services/googleWorkspace viene sostituito dal finto Drive.
import path from 'path';
import base from '../vite.config.ts';

export default async (env: any) => {
  const cfg: any = await (base as any)(env);
  cfg.plugins.push({
    name: 'fake-google-drive',
    enforce: 'pre',
    resolveId(source: string, importer?: string) {
      if (source.endsWith('services/googleWorkspace') && importer && !importer.includes('/e2e/fake/')) {
        return path.resolve(import.meta.dirname, 'fake/fakeGoogle.ts');
      }
      return null;
    },
  });
  cfg.server = { ...cfg.server, hmr: false, watch: null };
  return cfg;
};
