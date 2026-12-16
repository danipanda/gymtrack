/* Muñeco personalizado por usuario. Los correos se guardan como hash FNV-1a
   (no es seguridad: solo evita dejar el correo en claro en el repositorio).
   ?muneco=<variante> en la URL fuerza una variante para previsualizarla. */
const POR_CORREO = {
  dc8f8353: "merce" // Dani Mercé Daganzo
}

function fnv1a(texto) {
  let h = 0x811c9dc5
  for (const c of texto) {
    h ^= c.charCodeAt(0)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16)
}

export function varianteMuneco(user) {
  const forzada = new URLSearchParams(window.location.search).get("muneco")
  if (forzada) return forzada
  const email = user?.email?.trim().toLowerCase()
  return (email && POR_CORREO[fnv1a(email)]) || null
}
