import { initCommon } from '../../shared/src/common.js';
import { stitchHeadings } from './headings.js';
import { pageThread } from './trail.js';
import { initCloth } from './cloth.js';
import { needleCursor } from '../../shared/src/cursor.js';

initCommon({ headings: false, theme: { black: '#EFE2BC', cream: '#E9D9AE', thread: '#B8924A' } });
stitchHeadings(); pageThread(); initCloth(); needleCursor({ color: '#B8924A' });
