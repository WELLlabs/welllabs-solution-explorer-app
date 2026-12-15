// Lets Node load frontend source files the way Vite does:
//   import x from "./funderTour"   → ./funderTour.js
//   import x from "@/utils/thing"  → frontend/src/utils/thing.js
import { register } from 'node:module';

register('./resolve-like-vite.mjs', import.meta.url);
