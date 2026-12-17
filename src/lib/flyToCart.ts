export function flyToCart(
  sourceEl: HTMLElement | null,
  imageUrl?: string | null
) {
  if (typeof window === "undefined" || !sourceEl) return;

  const cartEl = document.getElementById("navbar-cart-button");
  if (!cartEl) return;

  const start = sourceEl.getBoundingClientRect();
  const end = cartEl.getBoundingClientRect();

  // Elemento visual que "vuela" desde el botón hasta el carrito
  const flyer = document.createElement("div");
  flyer.style.position = "fixed";
  flyer.style.left = `${start.left + start.width / 2 - 22}px`;
  flyer.style.top = `${start.top + start.height / 2 - 22}px`;
  flyer.style.width = "44px";
  flyer.style.height = "44px";
  flyer.style.borderRadius = "9999px";
  flyer.style.zIndex = "9999";
  flyer.style.pointerEvents = "none";
  flyer.style.overflow = "hidden";
  flyer.style.boxShadow = "0 10px 25px rgba(5, 150, 105, 0.45)";
  flyer.style.border = "2px solid #10b981";
  flyer.style.backgroundColor = "#059669";
  flyer.style.transition =
    "transform 0.65s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.65s ease";

  if (imageUrl) {
    const img = document.createElement("img");
    img.src = imageUrl;
    img.style.width = "100%";
    img.style.height = "100%";
    img.style.objectFit = "cover";
    flyer.appendChild(img);
  }

  document.body.appendChild(flyer);

  const deltaX = end.left + end.width / 2 - (start.left + start.width / 2);
  const deltaY = end.top + end.height / 2 - (start.top + start.height / 2);

  // Doble frame para garantizar que el navegador pinte la posición inicial antes de mover
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      flyer.style.transform = `translate(${deltaX}px, ${deltaY}px) scale(0.25)`;
      flyer.style.opacity = "0.2";
    });
  });

  // Limpiar del DOM al terminar la animación
  setTimeout(() => {
    flyer.remove();
  }, 700);
}
