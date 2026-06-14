import { createApp } from './vendor/ui/shell.js';
import { beamPage } from './pages/beam.js';
import { columnPage } from './pages/column.js';
import { slabPage } from './pages/slab.js';
import { anchoragePage } from './pages/anchorage.js';

createApp({
  title: 'EC2 Concrete',
  pages: [beamPage, columnPage, slabPage, anchoragePage],
});
