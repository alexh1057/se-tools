import { createApp } from './vendor/ui/shell.js';
import { unitsPage } from './pages/units.js';
import { barsPage } from './pages/bars.js';
import { materialsPage } from './pages/materials.js';
import { coverPage } from './pages/cover.js';

createApp({
  title: 'SE Lookups',
  pages: [unitsPage, barsPage, materialsPage, coverPage],
});
