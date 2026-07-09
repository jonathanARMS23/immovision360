import DOMPurify from "dompurify";

/**
 * Balises/attributs autorisés pour le contenu affiché dans le chat ARIA.
 *
 * Le contenu injecté via `dangerouslySetInnerHTML` provient de trois sources :
 *  - du texte développeur de confiance (messages d'accueil, ARIA_RULES) qui
 *    utilise uniquement `<span class="hi">` pour la mise en valeur ;
 *  - la réponse du modèle Ollama (NON fiable) ;
 *  - le texte saisi par l'utilisateur (NON fiable).
 *
 * On restreint donc l'HTML au strict nécessaire à l'habillage existant. Tout
 * le reste (scripts, handlers `on*`, iframes, `href`/`src`, styles inline…) est
 * supprimé par DOMPurify, ce qui neutralise le vecteur XSS sans casser le
 * rendu attendu.
 */
const ALLOWED_TAGS = ["span", "b", "strong", "em", "i", "br"];
const ALLOWED_ATTR = ["class"];

export function sanitizeAriaHtml(dirty: string): string {
  // DOMPurify nécessite un DOM. Côté serveur (SSR/prerender), seul le contenu
  // statique de confiance (message d'accueil hardcodé) est rendu — jamais la
  // réponse Ollama ni la saisie utilisateur, qui n'apparaissent qu'après
  // interaction côté client. On y renvoie donc l'entrée telle quelle pour
  // garder un rendu identique à l'hydratation ; la sanitisation réelle
  // s'exécute côté client, avant toute injection de contenu non fiable dans le
  // DOM vivant — là où une éventuelle charge XSS s'exécuterait.
  if (typeof window === "undefined") return dirty;
  return DOMPurify.sanitize(dirty, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
  });
}
