import { setLang, t } from '../i18n';
import { parseArgs } from '../lib/args';
import { CliError, EXIT } from '../lib/errors';
import {
  renderAll,
  renderCommand,
  renderJson,
  renderOverview,
  renderSearch,
  renderSubcommand,
  searchHelp,
} from '../lib/help-render';
import { findEntry, findSubcommand } from './registry';

function write(text: string): void {
  process.stdout.write(`${text}\n`);
}

export function helpCommand(argv: string[]): number {
  const { positionals, flags } = parseArgs(argv);
  setLang(typeof flags.lang === 'string' ? flags.lang : undefined);

  if (flags.all === true) {
    write(renderAll());
    return EXIT.OK;
  }

  const target = positionals[0];

  if (flags.json === true) {
    const data = renderJson(target);
    if (data == null) throw new CliError(`No help for "${target}".`, EXIT.USAGE);
    write(JSON.stringify(data, null, 2));
    return EXIT.OK;
  }

  if (!target) {
    write(renderOverview());
    return EXIT.OK;
  }

  const entry = findEntry(target);
  if (entry) {
    const subName = positionals[1];
    const sub = subName ? findSubcommand(entry, subName) : undefined;
    if (subName && !sub) {
      throw new CliError(`No subcommand "${subName}" for "${entry.name}".`, EXIT.USAGE);
    }
    write(sub ? renderSubcommand(entry, sub) : renderCommand(entry));
    return EXIT.OK;
  }

  const results = searchHelp(target);
  if (results.length > 0) {
    write(renderSearch(target, results));
    return EXIT.OK;
  }

  process.stderr.write(`${t('meta.noResults', { q: target })}\n`);
  return EXIT.USAGE;
}
