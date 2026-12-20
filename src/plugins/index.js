// Importing this file registers the built-in layer types. Third-party plugins call registerLayer() the same way.
import './image.js';
import './video.js';
import './bg.js';
import './shape.js';
import './text.js';
import './audio.js';
export { registerLayer, getLayer, layerTypes } from './registry.js';
