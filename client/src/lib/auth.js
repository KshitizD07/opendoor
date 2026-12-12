/**
 * In-memory access token store.
 *
 * The access token NEVER touches localStorage or sessionStorage.
 * It lives only in module scope - it survives React re-renders but
 * is intentionally lost on full page refresh (the AuthContext
 * handles silent re-hydration via the httpOnly refresh cookie).
 */

let _accessToken = null;

export const tokenStore = {
  get:   ()      => _accessToken,
  set:   (token) => { _accessToken = token; },
  clear: ()      => { _accessToken = null; },
};
