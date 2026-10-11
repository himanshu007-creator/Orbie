declare const __VIEW__: 'receipt' | 'timeline' | 'ghosts' | 'confirm';
interface ImportMetaEnv {
  readonly VITE_MODE?: 'mcp' | 'local';
  /** Optional link shown on the landing page; leave unset until the repository is public. */
  readonly VITE_REPO_URL?: string;
}
