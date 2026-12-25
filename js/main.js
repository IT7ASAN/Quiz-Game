import * as game from './game.js';

// Expose the public API on `window` so the inline onclick="..."
// handlers in index.html keep working unchanged.
Object.assign(window, game);

// Bootstrap once the DOM is parsed.
document.addEventListener('DOMContentLoaded', () => {
    game.initializeApp();
});
