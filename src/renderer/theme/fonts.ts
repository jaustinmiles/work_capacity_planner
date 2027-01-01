/**
 * Bundled (offline) OFL-1.1 faces for the skins. Latin subset only, at the weights Arco renders
 * (400 body, 500 titles, 600/700 strong) + Garamond italics for journal/markdown <em>.
 *
 * Imported from TS, NOT via CSS @import: Tailwind's PostCSS plugin inlines CSS @imports before
 * Vite rewrites url(), which leaves fontsource's relative `./files/*.woff2` paths broken.
 * @font-face is lazy — a face only downloads when a skin actually renders that family.
 */
import '@fontsource/cinzel/latin-400.css'
import '@fontsource/cinzel/latin-600.css'
import '@fontsource/cinzel/latin-700.css'
import '@fontsource/eb-garamond/latin-400.css'
import '@fontsource/eb-garamond/latin-400-italic.css'
import '@fontsource/eb-garamond/latin-500.css'
import '@fontsource/eb-garamond/latin-600.css'
import '@fontsource/eb-garamond/latin-600-italic.css'
import '@fontsource/eb-garamond/latin-700.css'
