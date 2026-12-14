#!/usr/bin/env node
/** 現状を1枚の図で出す。 */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { choiceSheet, currentFigure } from './lib/current-state.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
process.stdout.write(currentFigure(root));
process.stdout.write(choiceSheet());
