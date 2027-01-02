/**
 * Custom Elements Manifest Analyzer configuration for LitFlow.
 *
 * Includes a custom plugin to normalize `SignalLitElement` inheritance from
 * `src/signal-lit-element.ts` (a `SignalWatcher(LitElement)` mixin wrapper)
 * so all subclasses resolve their superclass chain and reactive properties cleanly.
 */

function signalLitElementPlugin() {
  return {
    name: 'signal-lit-element-plugin',
    packageLinkPhase({customElementsManifest}) {
      for (const mod of customElementsManifest.modules ?? []) {
        if (mod.path === 'src/signal-lit-element.ts') {
          const decl = (mod.declarations ?? []).find(
            (d) => d.name === 'SignalLitElement',
          );
          if (decl) {
            decl.kind = 'class';
            decl.superclass = {
              name: 'LitElement',
              package: 'lit',
            };
            decl.description =
              decl.description ||
              'Base class combining LitElement with @lit-labs/signals SignalWatcher.';
            delete decl.type;
          }
        }
        for (const decl of mod.declarations ?? []) {
          if (
            decl.kind === 'class' &&
            decl.superclass?.name === 'SignalLitElement'
          ) {
            decl.superclass = {
              name: 'SignalLitElement',
              module: 'src/signal-lit-element.ts',
            };
          }
          if (Array.isArray(decl.events)) {
            decl.events = decl.events.filter(
              (ev) => ev.name && ev.name !== 'eventName',
            );
          }
        }
      }
    },
  };
}

export default {
  globs: ['src/lit-*.ts', 'src/signal-lit-element.ts'],
  exclude: ['src/**/*.test.ts', 'src/lit-gemini-styles.ts'],
  outdir: '.',
  litelement: true,
  packagejson: false,
  plugins: [signalLitElementPlugin()],
};
